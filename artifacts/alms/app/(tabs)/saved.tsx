import React from 'react';
import { DonationListScreen } from '@/components/DonationListScreen';

export default function SavedScreen() {
  return (
    <DonationListScreen
      mode="saved"
      title="Saved"
      emptyIcon="bookmark"
      emptyTitle="Nothing saved yet"
      emptySubtitle="Tap Save on any donation card to keep its account details and flyer beyond 3 days."
    />
  );
}
