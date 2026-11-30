import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8080),

  // Database
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().default(3306),
  DB_USER: z.string(),
  DB_PASSWORD: z.string(),
  DB_NAME: z.string().default('utilization'),
  DB_POOL_MIN: z.coerce.number().default(2),
  DB_POOL_MAX: z.coerce.number().default(10),
  DB_ACQUIRE_TIMEOUT: z.coerce.number().default(30000),
  DB_IDLE_TIMEOUT: z.coerce.number().default(10000),

  // JWT
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('5h'),

  // Place names for sign-in locations ("Bengaluru, KA, India"): reverse geocoding on the server, cached in GeoPlace.
  // Default: OpenStreetMap Nominatim (free; at most 1 request a second, results cached). GEOCODE_ENABLED=false turns it off.
  GEOCODE_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  GEOCODE_URL: z.string().default('https://nominatim.openstreetmap.org/reverse'),
  // Nominatim asks every app to identify itself; set your own name / contact here
  GEOCODE_USER_AGENT: z.string().default('geo-lookup/1.0'),

  // Where an IP address is ("Bengaluru, KA, India · ACT Fibernet"), looked up once per IP and cached 30 days in IpPlace.
  // {ip} is replaced. Default ipapi.co (free tier: 1,000 lookups a day). IPGEO_ENABLED=false turns it off.
  IPGEO_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  IPGEO_URL: z.string().default('https://ipapi.co/{ip}/json/'),

  // CDN (BlazingCDN Swift)
  CDN_AUTH_URL: z.string().default('https://cdn15359691.blazingcdn.net/auth/v1.0'),
  CDN_USERNAME: z.string().optional(),
  CDN_API_KEY: z.string().optional(),
  CDN_CONTAINER: z.string().default('tapmind-people-hub'),
  CDN_PUBLIC_URL: z.string().default('https://cdn15359691.blazingcdn.net'),

  // Email
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('noreply@tapmind.com'),
  TA_EMAIL: z.string().default('talent@tapmind.com'),

  // App URLs
  FRONTEND_URL: z.string().default('http://localhost:3030'),
  APP_BASE_URL: z.string().default('http://localhost:8080'),

  // Web Push (required in prod; optional in dev — defaults to dummy values so seed/dev still work)
  VAPID_PUBLIC_KEY: z.string().default('BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjZEZqn7mknfnmSEyZdLANP_ipmWU'),
  VAPID_PRIVATE_KEY: z.string().default('UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls'),
  VAPID_EMAIL: z.string().email().default('admin@taskly.com'),

  // Google Calendar / Meet
  GOOGLE_CLIENT_EMAIL: z.string().optional(),
  GOOGLE_PRIVATE_KEY: z.string().optional(),
  GOOGLE_CALENDAR_ID: z.string().optional(),
  GOOGLE_IMPERSONATE_EMAIL: z.string().optional(),

  // Appraisal: RoleIDs (comma separated) who act as Finance (Assessor 3) and HR. Admins always can.
  APPRAISAL_FINANCE_ROLE_IDS: z.string().default(''),
  APPRAISAL_HR_ROLE_IDS: z.string().default(''),
  APPRAISAL_JOB_ENABLED: z.string().default('true').transform((v) => v !== 'false' && v !== '0'),
  // Date windows (employee days 1-15, assessors 16-30). Off: submitting sends the appraisal straight on, no waiting for dates.
  APPRAISAL_TIME_WINDOWS: z.string().default('false').transform((v) => v === 'true' || v === '1'),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌  Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
