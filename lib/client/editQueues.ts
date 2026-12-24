import type { QueryClient } from '@tanstack/react-query';
import type { EditQueue } from './editQueue';

// Outlives the pages, so that what could not be saved is there again when someone returns to its trip.
const queues = new WeakMap<QueryClient, Map<string, EditQueue>>();

/** The queue of a trip, made when it is first asked for. */
export function queueOf(client: QueryClient, tripId: string, make: () => EditQueue): EditQueue {
  const ofClient = queues.get(client) ?? new Map<string, EditQueue>();
  queues.set(client, ofClient);
  const queue = ofClient.get(tripId) ?? make();
  ofClient.set(tripId, queue);
  return queue;
}

/** Forgets every edit, for when someone logs out or somebody else logs in. */
export function endQueues(client: QueryClient): void {
  for (const queue of queues.get(client)?.values() ?? []) queue.end();
  queues.delete(client);
}
