/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co', pathname: '/storage/v1/object/**' },
    ],
    minimumCacheTTL: 2678400,
  },
  webpack: (config, { isServer, webpack }) => {
    if (isServer) {
      // pdf-parse tries to load test files via fs; ignore them
      config.resolve.alias['./test/unit/helpers/consolidate.js'] = false
    } else {
      // pptxgenjs (exportação de propostas) só usa fs/https quando roda no Node;
      // no navegador esses módulos ficam vazios.
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:/, (r) => { r.request = r.request.replace(/^node:/, '') }))
      config.resolve.fallback = { ...(config.resolve.fallback || {}), fs: false, https: false }
    }
    return config
  },
  experimental: {
    serverComponentsExternalPackages: ['pdf-parse'],
    outputFileTracingIncludes: {
      '/admin/manual': ['./MANUAL.md'],
    },
  },
};

export default nextConfig;
