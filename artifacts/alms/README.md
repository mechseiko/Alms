# Alms

Find the donation requests in the WhatsApp Statuses you have already watched. Copy the account number. Never forget who to send to.

## How it works

- **100% on-device:** No login, no backend, no uploads, no API keys. Alms never initiates payments.
- **WhatsApp & WhatsApp Business:** Uses Android Storage Access Framework (`StorageAccessFramework.requestDirectoryPermissionsAsync`) to read `Android/media/com.whatsapp/WhatsApp/Media/.Statuses` (and `com.whatsapp.w4b` for Business).
- **24-hour preservation:** New `.jpg`, `.png`, and `.mp4` files are copied immediately to the app's document directory so flyers don't vanish when statuses expire.
- **On-device OCR:** Uses `@react-native-ml-kit/text-recognition` on images and extracts 3 video frames (1s, 3s, 6s) via `expo-video-thumbnails` for `.mp4` statuses.
- **Nigerian bank detection:** Matches 10-digit account numbers (`\b\d{10}\b`) paired with donation keywords or 16 Nigerian banks (GTBank, Access, Zenith, UBA, First Bank, Opay, Kuda, Palmpay, Moniepoint, Wema, Sterling, Fidelity, Union, Stanbic, FCMB, Polaris).
- **Duplicate & scam awareness:** Groups cards sharing the same account number (`Seen N times`) and warns `Many posts, verify before sending` at 5+ posts. Every card is labeled `Unverified`.

## Testing notes

- On-device ML Kit OCR requires a custom Android APK build (it will not run inside Expo Go).
- Text-only WhatsApp statuses are not stored as files in `.Statuses`. You can still paste text into Alms using the `+` button in the header to test or save text-only requests.
- If the Android folder picker will not open `.Statuses` directly, use the fallback option in onboarding or Settings to select `Android/media/com.whatsapp/WhatsApp/Media` and navigate into `.Statuses`.
