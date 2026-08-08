import React from "react";
import { Linking, Text, TouchableOpacity } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import StackDocsScreen, { DocBullet, DocSection } from "@/components/StackDocsScreen";
import LegalWebLinks, {
  LegalInlineLink,
  TERMS_URL,
} from "@/components/LegalWebLinks";

export default function PrivacyPolicyScreen() {
  const { colors } = useTheme();
  return (
    <StackDocsScreen title="Privacy Policy" subtitle="How we handle your information" bannerPlacement="privacy_policy">
      {/* <LegalWebLinks current="privacy" /> */}

      <Text style={{ fontSize: 12, color: colors.textMuted, marginBottom: 20, lineHeight: 18 }}>
        Effective January 2026 · StyleSense AI (&quot;we&quot;, &quot;us&quot;, &quot;the App&quot;) — This policy supplements any in‑app disclosures and storefront terms you agreed to when installing the App.
      </Text>

      <DocSection heading="Overview">
        We build StyleSense AI to help you analyse style and try looks while respecting your data. By using the App with an account or cloud features, you confirm you have reviewed this Policy.
      </DocSection>

      <DocSection heading="Information we may process">
        Depending how you use the App we may handle:
      </DocSection>
      <DocBullet
        items={[
          "Account details when you sign up (e.g. email, display name where collected).",
          "Profile photo and wardrobe / analysis images when you upload or analyse them.",
          "Supabase-hosted app data tied to your account when sync is enabled (e.g. wardrobe items or saved analyses you store).",
          "Device-related data typical of mobile SDKs — to keep the App secure and stable.",
          "In-app interactions; analytics may appear in aggregated form where configured.",
        ]}
      />

      <DocSection heading="How we use information">
        To deliver AI analysis, previews (e.g. try-on, hair try-on), syncing and saved results, authenticate you, enforce security, comply with law, communicate service updates where permitted, and improve the product in line with aggregated or de-identified usage.
      </DocSection>

      <DocSection heading="AI & third‑party processors">
        Some features rely on inference and tooling partners (including image-edit routes where applicable). Your prompts/images may transit their systems solely to fulfil the requested feature — not sold for unrelated profiling in the absence of consent where required by law.
      </DocSection>

      <DocSection heading="Retention & your choices">
        You can replace or delete your profile photo from Profile in many setups, revoke permissions in device settings, and sign out — which limits future processing on‑device unless you reconnect. Stored cloud records typically follow deletion when you delete your account or request erasure according to backend policies and legal holds.
      </DocSection>

      <DocSection heading="Children">
        The App is not directed at children under 13 / below the age digital consent varies by region requires. Do not permit minors to submit personal data contrary to governing rules.
      </DocSection>

      <DocSection heading="International transfers">
        Your data may be processed in countries where we or subprocessors operate. We use safeguards appropriate for those transfers as required where you live.
      </DocSection>

      <DocSection heading="Updates">
        We may revise this Policy. Material changes should be signaled in‑app when practical; continuing to use StyleSense AI after posting updates constitutes acknowledgement unless local law demands explicit consent steps.
      </DocSection>

      <DocSection heading="Contact">
        Use Profile → Send Feedback for privacy‑related enquiries. If you operate a storefront listing, statutory contact details supplied there remain effective where applicable law requires them alongside this overview.
      </DocSection>

      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 8, lineHeight: 18 }}>
        Plain-language summary — not a waiver of storefront EULA/terms; read{" "}
        <LegalInlineLink href={TERMS_URL}>Terms of Use</LegalInlineLink>
        {" "}
        for license and liability clauses.
      </Text>

      <TouchableOpacity onPress={() => Linking.openURL(TERMS_URL)} style={{ marginTop: 12 }} hitSlop={8}>
        <Text style={{ fontSize: 12, color: colors.primary, lineHeight: 18 }}>
          {TERMS_URL}
        </Text>
      </TouchableOpacity>
    </StackDocsScreen>
  );
}
