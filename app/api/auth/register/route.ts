import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/db/mongoose';
import User from '@/models/User';
import { RegisterSchema } from '@/lib/validation/schemas';
import { signAccessToken, signRefreshToken, setAuthCookies } from '@/lib/auth/jwt';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = RegisterSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: validation.error.format(),
        },
        { status: 400 }
      );
    }

    const { name, email, password } = validation.data;

    await connectDB();

    // Check duplicate email
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email address already exists' },
        { status: 409 }
      );
    }

    // Hash password with bcrypt
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    let newUser;
    try {
      newUser = await User.create({
        name: name.trim(),
        email: email.toLowerCase().trim(),
        passwordHash,
        currency: 'INR',
        language: 'en',
      });
    } catch (error: unknown) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
        return NextResponse.json(
          { error: 'An account with this email address already exists' },
          { status: 409 }
        );
      }
      throw error;
    }

    const payload = {
      userId: newUser._id.toString(),
      email: newUser.email,
      name: newUser.name,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: newUser._id.toString(),
          name: newUser.name,
          email: newUser.email,
          profileImage: newUser.profileImage,
          currency: newUser.currency,
          language: newUser.language,
          role: newUser.role,
          savedItineraries: newUser.savedItineraries || [],
          savedDestinations: newUser.savedDestinations,
        },
      },
      { status: 201 }
    );

    return setAuthCookies(response, { accessToken, refreshToken });
  } catch (error) {
    console.error('Register error:', error);
    return NextResponse.json(
      { error: 'Internal server error during registration' },
      { status: 500 }
    );
  }
}
