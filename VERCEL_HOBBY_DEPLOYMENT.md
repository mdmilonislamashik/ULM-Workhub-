# Vercel Hobby deployment note

This production-clean build consolidates the API implementation into 7 Vercel
Serverless Function entry points, staying below the Hobby plan's 12-function
deployment limit.

The original API URLs are preserved through `vercel.json` rewrites, so the
frontend and payment gateway callback URLs do not need to change.

Entry points:
- /api/account-delete
- /api/payments
- /api/orders
- /api/profile
- /api/tmdb
- /api/users
- /api/video-url

Implementation handlers live under `lib/api-handlers/` and are not Vercel
function entry points.

After linking the project:
  vercel --prod

Set production environment variables in Vercel before testing payments.
