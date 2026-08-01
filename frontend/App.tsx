import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";
import {
  NavigationContainer,
  type NavigationContainerRef,
} from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import MainNavigation from "./src/navigation/MainNavigation";
import { logger } from "./src/utils/logger";

export default function App() {
  const navRef = useRef<NavigationContainerRef<Record<string, object | undefined>>>(null);
  const routeNameRef = useRef<string | undefined>();

  useEffect(() => {
    logger.info("app", `Boot platform=${Platform.OS}`);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.style.backgroundColor = "#F8FAFC";
      document.body.style.backgroundColor = "#F8FAFC";
      const root = document.getElementById("root");
      if (root) root.style.backgroundColor = "#F8FAFC";
    }
  }, []);

  return (
    <SafeAreaProvider>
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
        <MainNavigation />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
