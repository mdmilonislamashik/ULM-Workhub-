# ULM WorkHub AdSense Setup

## Current status
The website is **AdSense-ready but not activated**. This is intentional. Google approval cannot be guaranteed by code, and the publisher ID must belong to the approved AdSense account.

## 1. Prepare the site
Before applying, make sure the production domain has:
- Original useful content, especially the Guides / educational section.
- Working navigation and no broken public pages.
- Privacy Policy, Terms and Contact pages.
- Clear description of the business and marketplace.
- No copyrighted or unauthorized content.
- Real user value beyond advertising.
- No artificial traffic, forced clicks, click exchanges or misleading ad placement.

## 2. Add your publisher ID
Open `js/config.js` and set:

```js
ADSENSE_PUBLISHER_ID: "ca-pub-XXXXXXXXXXXXXXXX",
ADSENSE_ENABLED: true,
ADSENSE_AUTO_ADS: false,
ADSENSE_REQUIRE_CONSENT: true,
```

Use the exact publisher ID supplied by Google.

## 3. Create ad units
The project contains slots such as:
- `HOME_TOP`
- `HOME_MID`
- `MARKETPLACE_TOP`
- `MARKETPLACE_BOTTOM`
- `JOBS_MID`
- `GAMES_BOTTOM`
- `GUIDES_TOP`
- `GUIDES_BOTTOM`

If your AdSense account gives you fixed ad-unit IDs, replace the slot names in the HTML with those numeric IDs. If you use Auto ads, configure Auto ads in the AdSense dashboard and keep the site's manual slots conservative.

## 4. Important policy rule
Never promise users money, points, discounts or access in exchange for clicking an AdSense ad. Never ask users to click ads. Do not use bots, refresh loops, hidden ads or artificial traffic.

## 5. Consent
The build includes a lightweight advertising-consent gate. For visitors in regions where Google requires a certified consent management platform, use Google's current approved CMP / consent tooling rather than relying on this lightweight banner alone.

## 6. `ads.txt`
After AdSense gives you the exact `ads.txt` line, create `/ads.txt` at the site root. Do not invent the line. A template is included as `ads.txt.example`.

## 7. Approval checklist
1. Deploy to your real domain.
2. Verify HTTPS and all public routes.
3. Test signup/login and marketplace flows.
4. Remove demo/placeholder content that is not useful to visitors.
5. Add original guides and marketplace content regularly.
6. Add the approved publisher ID only after you have it.
7. Submit the domain through your AdSense account.
8. Wait for Google's review.
