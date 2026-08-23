import mongoose, { Document, Model, Schema } from 'mongoose';

export interface IReadyMadeDay {
  dayNumber: number;
  city: string;
  title: string;
  description: string;
  activities: string[];
  estimatedCost: number;
  food: number;
  transport: number;
  notes?: string;
}

export interface IReadyMadeItinerary extends Document {
  title: string;
  slug: string;
  description: string;
  country: string;
  region: string;
  cities: string[];
  coverImage: string;
  durationDays: number;
  durationNights: number;
  travelStyles: string[];
  bestTime: string;
  budgetCategory: 'Budget' | 'Moderate' | 'Premium';
  estimatedBudget: number;
  costBreakdown: Record<string, number>;
  days: IReadyMadeDay[];
  featured: boolean;
  published: boolean;
}

const ReadyMadeDaySchema = new Schema<IReadyMadeDay>({
  dayNumber: { type: Number, required: true }, city: { type: String, required: true }, title: { type: String, required: true },
  description: { type: String, required: true }, activities: { type: [String], default: [] }, estimatedCost: { type: Number, default: 0 },
  food: { type: Number, default: 0 }, transport: { type: Number, default: 0 }, notes: String,
}, { _id: false });

const ReadyMadeItinerarySchema = new Schema<IReadyMadeItinerary>({
  title: { type: String, required: true, trim: true }, slug: { type: String, required: true, unique: true, index: true }, description: { type: String, required: true },
  country: { type: String, required: true, index: true }, region: { type: String, required: true, index: true }, cities: { type: [String], default: [] }, coverImage: { type: String, required: true },
  durationDays: { type: Number, required: true }, durationNights: { type: Number, required: true }, travelStyles: { type: [String], default: [] }, bestTime: { type: String, required: true },
  budgetCategory: { type: String, enum: ['Budget', 'Moderate', 'Premium'], default: 'Moderate' }, estimatedBudget: { type: Number, required: true }, costBreakdown: { type: Schema.Types.Mixed, default: {} }, days: { type: [ReadyMadeDaySchema], default: [] },
  featured: { type: Boolean, default: false, index: true }, published: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export const ReadyMadeItinerary: Model<IReadyMadeItinerary> = mongoose.models.ReadyMadeItinerary || mongoose.model<IReadyMadeItinerary>('ReadyMadeItinerary', ReadyMadeItinerarySchema);
export default ReadyMadeItinerary;
