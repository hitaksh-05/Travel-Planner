import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IActivity extends Document {
  _id: mongoose.Types.ObjectId;
  slug: string;
  cityId: string; // references city slug or id
  name: string;
  category: 'Sightseeing' | 'Food' | 'Culture' | 'Adventure' | 'Shopping' | 'Entertainment';
  description: string;
  durationMinutes: number;
  cost: number;
  image: string;
  rating: number;
  latitude?: number;
  longitude?: number;
  createdAt: Date;
  updatedAt: Date;
}

const ActivitySchema = new Schema<IActivity>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    cityId: {
      type: String,
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: ['Sightseeing', 'Food', 'Culture', 'Adventure', 'Shopping', 'Entertainment'],
      default: 'Sightseeing',
      index: true,
    },
    description: {
      type: String,
      required: true,
    },
    durationMinutes: {
      type: Number,
      default: 120,
    },
    cost: {
      type: Number,
      default: 0,
    },
    image: {
      type: String,
      required: true,
    },
    rating: {
      type: Number,
      default: 4.5,
    },
    latitude: Number,
    longitude: Number,
  },
  {
    timestamps: true,
  }
);

export const Activity: Model<IActivity> = mongoose.models.Activity || mongoose.model<IActivity>('Activity', ActivitySchema);
export default Activity;
