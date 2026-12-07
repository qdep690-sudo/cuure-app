import { Platform } from "react-native";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

/** Clears the native SDK session without removing the user's Google account. */
let nativeOperation = Promise.resolve();

export async function clearNativeGoogleSession(): Promise<void> {
  if (Platform.OS !== "android") return;
  nativeOperation = nativeOperation.then(async () => {
    try {
      await GoogleSignin.signOut();
    } catch {
      // The SDK may report an error when no native session exists.
    }
  });
  await nativeOperation;
}
