import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ITripStop {
  id: string;
  cityId: string;
  order: number;
  startDate: string;
  endDate: string;
  durationDays: number;
}

export interface ITripActivity {
  id: string;
  activityId?: string;
  customName?: string;
  stopId?: string;
  dayIndex: number;
  timeSlot: string;
  durationMinutes: number;
  cost: number;
  category: string;
  completed?: boolean;
  notes?: string;
}

export interface ITripExpense {
  id: string;
  title: string;
  category: 'Transport' | 'Accommodation' | 'Activities' | 'Food' | 'Miscellaneous';
  amount: number;
  date: string;
}

export interface ITrip extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | string;
  name: string;
  description: string;
  coverImage: string;
  startDate: string;
  endDate: string;
  budget: number;
  status: 'upcoming' | 'ongoing' | 'completed';
  isPublic: boolean;
  publicId: string;
  stops: ITripStop[];
  activities: ITripActivity[];
  customExpenses: ITripExpense[];
  createdAt: Date;
  updatedAt: Date;
}

const TripStopSchema = new Schema<ITripStop>(
  {
    id: { type: String, required: true },
    cityId: { type: String, required: true },
    order: { type: Number, default: 1 },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    durationDays: { type: Number, default: 3 },
  },
  { _id: false }
);

const TripActivitySchema = new Schema<ITripActivity>(
  {
    id: { type: String, required: true },
    activityId: { type: String },
    customName: { type: String },
    stopId: { type: String },
    dayIndex: { type: Number, default: 1 },
    timeSlot: { type: String, default: '10:00' },
    durationMinutes: { type: Number, default: 120 },
    cost: { type: Number, default: 0 },
    category: { type: String, default: 'Sightseeing' },
    completed: { type: Boolean, default: false },
    notes: { type: String, default: '' },
  },
  { _id: false }
);

const TripExpenseSchema = new Schema<ITripExpense>(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    category: {
      type: String,
      enum: ['Transport', 'Accommodation', 'Activities', 'Food', 'Miscellaneous'],
      default: 'Miscellaneous',
    },
    amount: { type: Number, required: true },
    date: { type: String, default: '' },
  },
  { _id: false }
);

const TripSchema = new Schema<ITrip>(
  {
    userId: {
      type: Schema.Types.Mixed, // Supports ObjectId or string
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Trip name is required'],
      trim: true,
      maxlength: [120, 'Trip name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      default: 'Personal multi-city itinerary.',
    },
    coverImage: {
      type: String,
      default: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80',
    },
    startDate: {
      type: String,
      default: () => new Date().toISOString().split('T')[0],
    },
    endDate: {
      type: String,
      default: () => new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    },
    budget: {
      type: Number,
      default: 50000,
    },
    status: {
      type: String,
      enum: ['upcoming', 'ongoing', 'completed'],
      default: 'upcoming',
    },
    isPublic: {
      type: Boolean,
      default: false,
      index: true,
    },
    publicId: {
      type: String,
      unique: true,
      index: true,
    },
    stops: {
      type: [TripStopSchema],
      default: [],
    },
    activities: {
      type: [TripActivitySchema],
      default: [],
    },
    customExpenses: {
      type: [TripExpenseSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const Trip: Model<ITrip> = mongoose.models.Trip || mongoose.model<ITrip>('Trip', TripSchema);
export default Trip;
