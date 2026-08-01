import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";
import {
  NavigationContainer,
  type NavigationContainerRef,
} from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PaperProvider } from "react-native-paper";
import MainNavigation from "./src/navigation/MainNavigation";
import { paperTheme } from "./src/theme/paperTheme";
import { logger } from "./src/utils/logger";
import { UserProvider } from "./src/context/UserContext";

export default function App() {
  const navRef = useRef<NavigationContainerRef<Record<string, object | undefined>> | null>(null);
  const routeNameRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    logger.info("app", `Boot platform=${Platform.OS}`);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.style.backgroundColor = paperTheme.colors.background;
      document.body.style.backgroundColor = paperTheme.colors.background;
      const root = document.getElementById("root");
      if (root) root.style.backgroundColor = paperTheme.colors.background;
    }
  }, []);

  return (
    <SafeAreaProvider>
      <PaperProvider theme={paperTheme}>
        <NavigationContainer
          ref={navRef}
          onReady={() => {
            const name = navRef.current?.getCurrentRoute()?.name;
            routeNameRef.current = name;
            logger.info("nav", `Ready → ${name ?? "unknown"}`);
          }}
          onStateChange={() => {
            const previous = routeNameRef.current;
            const current = navRef.current?.getCurrentRoute()?.name;
            if (current && previous !== current) {
              logger.info("nav", `${previous ?? "—"} → ${current}`);
              routeNameRef.current = current;
            }
          }}
        >
          <UserProvider>
            <MainNavigation />
          </UserProvider>
        </NavigationContainer>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
