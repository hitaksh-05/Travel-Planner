import { NextResponse } from 'next/server';
import { ensureDatabaseSeeded } from '@/lib/services/seedService';

export async function POST() {
  try {
    const result = await ensureDatabaseSeeded();
    return NextResponse.json({
      success: true,
      message: 'Database checked and seeded successfully.',
      result,
    });
  } catch (error) {
    console.error('Seed API error:', error);
    return NextResponse.json({ error: 'Failed to seed database' }, { status: 500 });
  }
}
