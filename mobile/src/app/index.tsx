import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '@/theme/tokens';

// Skeleton home screen: tokens only. Real sections are built per use case (UC-SEARCH-01).
export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Nhà Đẹp Quá' }} />
      <View style={styles.hero}>
        <Text style={styles.title}>Mua bán, cho thuê nhà đất trên toàn quốc</Text>
        <Text style={styles.subtitle}>Ứng dụng đang được xây dựng.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  hero: { backgroundColor: colors.brand, padding: spacing.xl, gap: spacing.sm },
  title: { color: colors.surface, fontSize: 28, fontWeight: '700', lineHeight: 34 },
  subtitle: { color: colors.actionSoft, fontSize: 16 },
});
