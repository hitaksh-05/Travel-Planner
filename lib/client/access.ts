import type { TripRole } from '@/lib/domain/types';

/** Whether this person may change the trip. The server decides; this only hides what it would refuse. */
export const canEdit = ({ role }: { role: TripRole }): boolean => role !== 'viewer';
