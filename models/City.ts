import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ICity extends Document {
  _id: mongoose.Types.ObjectId;
  slug: string;
  name: string;
  country: string;
  region: string;
  description: string;
  image: string;
  costIndex: 'Budget' | 'Moderate' | 'Luxury';
  dailyAvgCost: number;
  popularity: number;
  latitude: number;
  longitude: number;
  createdAt: Date;
  updatedAt: Date;
}

const CitySchema = new Schema<ICity>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      index: true,
    },
    country: {
      type: String,
      required: true,
      index: true,
    },
    region: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      required: true,
    },
    costIndex: {
      type: String,
      enum: ['Budget', 'Moderate', 'Luxury'],
      default: 'Moderate',
    },
    dailyAvgCost: {
      type: Number,
      required: true,
      default: 5000,
    },
    popularity: {
      type: Number,
      default: 80,
    },
    latitude: {
      type: Number,
      required: true,
    },
    longitude: {
      type: Number,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

export const City: Model<ICity> = mongoose.models.City || mongoose.model<ICity>('City', CitySchema);
export default City;
