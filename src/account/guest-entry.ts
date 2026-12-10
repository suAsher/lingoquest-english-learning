import { createContext, useContext } from "react";

/** Lets the guest learning app open the sign-in page that the account shell owns. */
export const GuestSignInContext = createContext<(() => void) | null>(null);
export const useGuestSignIn = () => useContext(GuestSignInContext);
