/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "nodemailer"],
  images: { unoptimized: true },
};

export default nextConfig;
