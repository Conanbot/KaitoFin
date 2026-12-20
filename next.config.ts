import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

function buildAllowedDevOrigins(): string[] {
  const origins = new Set<string>([
    'localhost',
    '127.0.0.1',
    'ais-dev-fmhhybwaza2xpsv7zxhz5u-651309121949.asia-southeast1.run.app',
    'ais-pre-fmhhybwaza2xpsv7zxhz5u-651309121949.asia-southeast1.run.app',
  ]);

  const appUrl = process.env.APP_URL;
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(appUrl);
      if (parsed.hostname) {
        origins.add(parsed.hostname);
      }
    } catch {
      // Ignore malformed APP_URL
    }
  }

  return Array.from(origins);
}

export default function nextConfig(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    distDir: isDevServer ? '.next-dev' : '.next',
    reactStrictMode: true,
    ...(isDevServer ? { allowedDevOrigins: buildAllowedDevOrigins() } : {}),
    eslint: {
      ignoreDuringBuilds: true,
    },
    typescript: {
      ignoreBuildErrors: true,
    },
    productionBrowserSourceMaps: false,
    images: {
      remotePatterns: [
        {
          protocol: 'https',
          hostname: 'picsum.photos',
          port: '',
          pathname: '/**',
        },
      ],
    },
    output: 'standalone',
    serverExternalPackages: ['pg', 'firebase-admin'],
    experimental: {
      webpackMemoryOptimizations: true,
      preloadEntriesOnStart: false,
      cpus: 1,
    },
    transpilePackages: ['motion'],
    async headers() {
      return [
        {
          source: '/(.*)',
          headers: [
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          ],
        },
      ];
    },
    webpack: (config, { dev }) => {
      if (!dev) {
        config.cache = false;
      }
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      if (dev && process.env.DISABLE_HMR === 'true') {
        config.watchOptions = {
          ignored: /.*/,
        };
      }
      return config;
    },
  };
}
