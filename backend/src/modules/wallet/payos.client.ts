import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.validation.js';

/** PayOS payment-request statuses (GET /v2/payment-requests/{id}). */
export type PayosStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'UNDERPAID' | 'CANCELLED' | 'EXPIRED' | 'FAILED';

export interface PayosLink {
  paymentLinkId: string;
  checkoutUrl: string;
}

export interface PayosPaymentInfo {
  orderCode: number;
  amount: number;
  amountPaid: number;
  status: PayosStatus;
}

/** `data` of a PayOS webhook (only the fields we read are typed). */
export interface PayosWebhookData {
  orderCode: number;
  amount: number;
  code: string;
  reference?: string;
  paymentLinkId?: string;
  transactionDateTime?: string;
  [field: string]: unknown;
}

export interface PayosWebhookBody {
  code: string;
  desc?: string;
  success?: boolean;
  data: PayosWebhookData;
  signature: string;
}

const hmac = (key: string, text: string) => createHmac('sha256', key).update(text).digest('hex');

/** PayOS signature text: fields sorted by name, `key=value` joined with `&`, null → "". */
export function payosSignatureText(data: Record<string, unknown>): string {
  return Object.keys(data)
    .sort()
    .map((key) => {
      const value = data[key];
      if (value === null || value === undefined || value === 'null' || value === 'undefined') return `${key}=`;
      if (typeof value === 'object') return `${key}=${JSON.stringify(value)}`;
      return `${key}=${String(value as string | number | boolean)}`;
    })
    .join('&');
}

/** Constant-time check of a webhook signature with the checksum key. */
export function verifyPayosSignature(checksumKey: string, data: Record<string, unknown>, signature: string): boolean {
  if (!checksumKey || typeof signature !== 'string' || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(hmac(checksumKey, payosSignatureText(data)), 'hex');
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

/** Signs data the way PayOS does (tests and payment-link requests). */
export function signPayos(checksumKey: string, data: Record<string, unknown>): string {
  return hmac(checksumKey, payosSignatureText(data));
}

/**
 * Minimal PayOS client (https://payos.vn/docs/api/): create a payment link, read its
 * status, cancel it, verify webhooks. Credentials never leave this class or the logs.
 */
@Injectable()
export class PayosClient {
  private readonly logger = new Logger(PayosClient.name);
  private readonly clientId: string;
  private readonly apiKey: string;
  private readonly checksumKey: string;
  private readonly baseUrl: string;

  constructor(config: ConfigService<Env, true>) {
    this.clientId = config.get('PAYOS_CLIENT_ID');
    this.apiKey = config.get('PAYOS_API_KEY');
    this.checksumKey = config.get('PAYOS_CHECKSUM_KEY');
    this.baseUrl = config.get('PAYOS_API_URL').replace(/\/$/, '');
  }

  get configured(): boolean {
    return Boolean(this.clientId && this.apiKey && this.checksumKey);
  }

  verifyWebhook(body: PayosWebhookBody): boolean {
    return (
      typeof body?.data === 'object' &&
      body.data !== null &&
      verifyPayosSignature(this.checksumKey, body.data, body.signature)
    );
  }

  async createLink(params: {
    orderCode: number;
    amount: number;
    description: string;
    returnUrl: string;
    cancelUrl: string;
    expiresAt: Date;
  }): Promise<PayosLink> {
    const signed = {
      amount: params.amount,
      cancelUrl: params.cancelUrl,
      description: params.description,
      orderCode: params.orderCode,
      returnUrl: params.returnUrl,
    };
    const data = await this.call<{ paymentLinkId: string; checkoutUrl: string }>('POST', '/v2/payment-requests', {
      ...signed,
      expiredAt: Math.floor(params.expiresAt.getTime() / 1000),
      signature: signPayos(this.checksumKey, signed),
    });
    return { paymentLinkId: data.paymentLinkId, checkoutUrl: data.checkoutUrl };
  }

  async getPayment(orderCode: number): Promise<PayosPaymentInfo> {
    const data = await this.call<{ orderCode: number; amount: number; amountPaid: number; status: PayosStatus }>(
      'GET',
      `/v2/payment-requests/${orderCode}`,
    );
    return { orderCode: data.orderCode, amount: data.amount, amountPaid: data.amountPaid, status: data.status };
  }

  async cancel(orderCode: number, reason: string): Promise<void> {
    await this.call('POST', `/v2/payment-requests/${orderCode}/cancel`, { cancellationReason: reason });
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    if (!this.configured) throw unavailable();
    let response: Response;
    try {
      const headers = { 'x-client-id': this.clientId, 'x-api-key': this.apiKey, 'Content-Type': 'application/json' };
      const signal = AbortSignal.timeout(10_000);
      response = await fetch(
        `${this.baseUrl}${path}`,
        method === 'GET' ? { headers, signal } : { method, headers, body: JSON.stringify(body ?? {}), signal },
      );
    } catch (error) {
      this.logger.warn(`PayOS ${method} ${path} failed: ${(error as Error).message}`);
      throw unavailable();
    }
    const payload = (await response.json().catch(() => null)) as { code?: string; desc?: string; data?: T } | null;
    if (!response.ok || payload?.code !== '00' || !payload.data) {
      this.logger.warn(`PayOS ${method} ${path} answered ${response.status} ${payload?.code} ${payload?.desc}`);
      throw unavailable();
    }
    return payload.data;
  }
}

const unavailable = () =>
  new AppException(
    'PAYMENT_UNAVAILABLE',
    'Cổng thanh toán đang tạm gián đoạn. Vui lòng thử lại sau ít phút.',
    HttpStatus.SERVICE_UNAVAILABLE,
  );
