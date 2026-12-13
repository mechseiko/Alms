import React from 'react';
import { DonationListScreen } from '@/components/DonationListScreen';

export default function TodayScreen() {
  return (
    <DonationListScreen
      mode="today"
      title="Today"
      emptyIcon="inbox"
      emptyTitle="No donation requests yet"
      emptySubtitle="Watch statuses in WhatsApp, then pull down to scan. Detected bank details will appear here."
    />
  );
}
