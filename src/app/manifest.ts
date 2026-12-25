import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Face Attendance',
    short_name: 'Attendance',
    description: 'Look at the camera and you are marked present.',
    start_url: '/',
    display: 'standalone',
    background_color: '#eef1f4',
    theme_color: '#eef1f4',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  }
}
