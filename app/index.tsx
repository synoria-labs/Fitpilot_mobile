import React, { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { hasHandledAiAssistantSetup } from '../src/services/aiAssistantConsent';
import { hasHandledConnectedHealthSetupForInstallation } from '../src/services/connectedHealthInstallation';
import { useAuthStore } from '../src/store/authStore';

type InstallationSetupCheck = {
  userId: string;
  handled: boolean;
};

/**
 * Where the app opens: sign-in, then onboarding, then Salud conectada, then
 * the copilot's step, then the tabs. Each step that was already done (or
 * skipped) on this phone is passed over.
 */
export default function Index() {
  const { isAuthenticated, user } = useAuthStore();
  const [installationSetupCheck, setInstallationSetupCheck] =
    useState<InstallationSetupCheck | null>(null);
  const [copilotSetupCheck, setCopilotSetupCheck] = useState<InstallationSetupCheck | null>(null);

  const shouldCheckInstallation =
    isAuthenticated &&
    user?.onboardingStatus === 'completed' &&
    user.connectedHealthSetupStatus === 'completed';

  const shouldCheckCopilot = isAuthenticated && user?.onboardingStatus === 'completed';

  useEffect(() => {
    if (!shouldCheckInstallation || !user?.id) {
      setInstallationSetupCheck(null);
      return;
    }

    let cancelled = false;
    const userId = user.id;

    setInstallationSetupCheck(null);
    void hasHandledConnectedHealthSetupForInstallation(userId)
      .then((handled) => {
        if (!cancelled) {
          setInstallationSetupCheck({ userId, handled });
        }
      })
      .catch(() => {
        if (!cancelled) {
          // A storage failure must not leave an authenticated user on a blank route.
          setInstallationSetupCheck({ userId, handled: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [shouldCheckInstallation, user?.id]);

  useEffect(() => {
    if (!shouldCheckCopilot || !user?.id) {
      setCopilotSetupCheck(null);
      return;
    }

    let cancelled = false;
    const userId = String(user.id);

    setCopilotSetupCheck(null);
    // Never rejects: a storage failure counts as handled.
    void hasHandledAiAssistantSetup(userId).then((handled) => {
      if (!cancelled) {
        setCopilotSetupCheck({ userId, handled });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [shouldCheckCopilot, user?.id]);

  // Redirect based on auth state
  if (isAuthenticated) {
    if (user?.onboardingStatus !== 'completed') {
      return <Redirect href="/onboarding" />;
    }

    const setup = user?.connectedHealthSetupStatus;
    if (setup === 'completed') {
      if (installationSetupCheck?.userId !== user.id) {
        return null;
      }

      if (!installationSetupCheck.handled) {
        return <Redirect href="/health-setup" />;
      }
    } else if (setup !== 'skipped') {
      return <Redirect href="/health-setup" />;
    }

    if (copilotSetupCheck?.userId !== String(user.id)) {
      return null;
    }

    if (!copilotSetupCheck.handled) {
      return <Redirect href="/copilot-setup" />;
    }

    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/login" />;
}
