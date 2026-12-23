/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "nodemailer"],
  images: { unoptimized: true },
  async redirects() {
    return [
      {
        source: "/",
        destination: "https://www.modestvintageplayer.com/pages/creators-club",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
