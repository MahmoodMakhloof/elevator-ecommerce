import nextConfig from "eslint-config-next";

export default [
  {
    ignores: ["node_modules", ".next"]
  },
  {
    ...nextConfig(),
    rules: {
      ...(nextConfig().rules ?? {}),
      "@next/next/no-img-element": "off"
    }
  }
];

