import { NextRequest, NextResponse } from 'next/server';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.montralifts.com/api/v1';

export function createUploadRoute(entity: 'blog' | 'lift-types' | 'clients' | 'portfolio') {
  return async function POST(request: NextRequest) {
    try {
      const token = request.headers.get('Authorization')?.replace('Bearer ', '');
      
      if (!token) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        );
      }

      const formData = await request.formData();
      
      // Create a new FormData to send to backend
      const backendFormData = new FormData();
      const file = formData.get('file');
      
      if (!file) {
        return NextResponse.json(
          { error: 'No file provided' },
          { status: 400 }
        );
      }
      
      backendFormData.append('file', file);

      const response = await fetch(
        `${API_URL}/cms/${entity}/upload-image`,
        {
          method: 'POST',
          body: backendFormData,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const error = await response.text();
        return NextResponse.json(
          { error: error || 'Upload failed' },
          { status: response.status }
        );
      }

      const data = await response.json();
      return NextResponse.json(data);
    } catch (error) {
      console.error('Upload error:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  };
}
