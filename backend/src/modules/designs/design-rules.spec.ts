import { designerActions, editUnpublishes, parseLot } from './design-rules.js';

describe('design rules', () => {
  it('offers each designer action only from its statuses', () => {
    expect(designerActions('DRAFT')).toEqual(['SUBMIT', 'DELETE']);
    expect(designerActions('REJECTED')).toEqual(['SUBMIT', 'DELETE']);
    expect(designerActions('PENDING_REVIEW')).toEqual(['DELETE']);
    expect(designerActions('APPROVED')).toEqual(['HIDE', 'DELETE']);
    expect(designerActions('HIDDEN')).toEqual(['SHOW', 'DELETE']);
  });

  it('unpublishes on edit only when the design is (or was) public', () => {
    expect(editUnpublishes('APPROVED')).toBe(true);
    expect(editUnpublishes('HIDDEN')).toBe(true);
    expect(editUnpublishes('DRAFT')).toBe(false);
  });

  it('reads lot sizes', () => {
    expect(parseLot('5x20')).toEqual({ width: 5, length: 20 });
    expect(parseLot('5,5 × 18')).toEqual({ width: 5.5, length: 18 });
    expect(parseLot('5x')).toBeNull();
  });
});
