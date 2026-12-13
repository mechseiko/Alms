import React from 'react';
import { DonationListScreen } from '@/components/DonationListScreen';

export default function DoneScreen() {
  return (
    <DonationListScreen
      mode="done"
      title="Done"
      emptyIcon="check-circle"
      emptyTitle="No completed donations"
      emptySubtitle="Mark a donation as donated after sending so you can keep track of who you've already helped."
    />
  );
}
