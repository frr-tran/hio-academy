import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    allowedDevOrigins: [
      'https://9000-firebase-studio-1757759157204.cluster-wurh6gchdjcjmwrw2tqtufvhss.cloudworkstations.dev',
      'https://6000-firebase-studio-1757759157204.cluster-wurh6gchdjcjmwrw2tqtufvhss.cloudworkstations.dev'
    ],
  },
};

export default nextConfig;
