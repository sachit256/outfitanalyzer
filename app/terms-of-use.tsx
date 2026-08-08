import React from "react";
import { Linking, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import StackDocsScreen, { DocBullet, DocSection } from "@/components/StackDocsScreen";
import {
  LegalInlineLink,
  PRIVACY_URL,
  TERMS_URL,
} from "@/components/LegalWebLinks";

export default function TermsOfUseScreen() {
  const { colors } = useTheme();
  return (
    <StackDocsScreen title="Terms of Use" subtitle="Licence · acceptable use · limitations" bannerPlacement="terms_of_use">
      <Text style={{ fontSize: 12, color: colors.textMuted, marginBottom: 8, lineHeight: 18 }}>
        Effective January 2026. These Terms govern your use of StyleSense AI. Your app store licence may add further rules.
      </Text>

      <TouchableOpacity onPress={() => Linking.openURL(TERMS_URL)} style={{ marginBottom: 20 }} hitSlop={8}>
        <Text style={{ fontSize: 12, color: colors.primary, lineHeight: 18, textDecorationLine: "underline" }}>
          {TERMS_URL}
        </Text>
      </TouchableOpacity>

      <View style={{ marginBottom: 22 }}>
        <Text style={{ fontSize: 14, fontWeight: "800", color: colors.textPrimary, marginBottom: 10, letterSpacing: -0.2 }}>
          Acceptance
        </Text>
        <Text style={{ fontSize: 14, color: colors.textSecondary, lineHeight: 22 }}>
          By installing or using the App (including signing in), you agree to these Terms and our{" "}
          <LegalInlineLink href={PRIVACY_URL}>Privacy Policy</LegalInlineLink>
          . If you disagree, stop using the App.
        </Text>
      </View>

      <DocSection heading="Licence">
        We grant you a personal, non-exclusive, non-transferable, revocable licence to install and run the officially distributed build on devices you own or control, for lawful personal styling and wardrobe-related use only.
      </DocSection>

      <DocSection heading="Acceptable use">
        You agree not to:
      </DocSection>
      <DocBullet
        items={[
          "Bypass security, abuse automation against our servers, scrape beyond ordinary personal browsing, or reverse engineer the App beyond what compulsory law permits.",
          "Upload illegal, infringing, deceptive, sexually exploitative, hateful, or harassing material.",
          "Misrepresent identity or someone else’s likeness without permission where unlawful.",
          "Resell pooled access as an unauthorised API gateway, systematically harvest others’ content, or evade Premium or entitlement controls.",
        ]}
      />

      <DocSection heading="AI and generated output">
        Scores, images, captions, sliders, muse/DNA/coach commentary, previews (such as hairstyle or outfit try‑on), dermatology/skin tools if surfaced, reminders, disclaimers neighbouring medical‑style labels or percentages are illustrative and may be wrong — not medical, dermatological, legal, financial, or tailoring advice.
      </DocSection>

      <DocSection heading="Intellectual property">
        You retain your photos and wording you originate. Aside from those materials needed to operate the Service, logos, onboarding content, codebase, integrations, default UI/branding assets, aggregated internal prompt scaffolding (excluding your verbatim input), and analogous materials belong to us or our licensors unless stated otherwise — subject only to licences you grant implicitly by uploading needed to operate the Service.
      </DocSection>

      <DocSection heading="Disclaimers">
        {'THE APP AND EVERYTHING IT PRODUCES ARE PROVIDED \"AS IS\" AND \"AS AVAILABLE.\" WE DISCLAIM IMPLIED WARRANTIES INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT WHERE LOCAL LAW LETS THOSE DISCLAIMER STAND.'}
      </DocSection>

      <DocSection heading="Limitation of liability">
        To the fullest extent permitted by law, neither we nor our affiliates or suppliers shall be liable for indirect, incidental, consequential, punitive, special, or exemplary damages, or for lost profits, data, goodwill, or reliance losses tied to inaccurate AI outputs, outages, unauthorised access notwithstanding reasonable safeguards, or shopping-linked suggestions except where statutes forbid such exclusions. Aggregate liability capped at fees you paid for StyleSense‑related subscriptions or one‑time IAP to us within the preceding twelve months, or a small statutory nominal floor if no fees apply whichever is greater where required. Mandatory consumer protections in your country prevail over conflicting lines above where they conflict.
      </DocSection>

      <DocSection heading="Indemnity">
        You will defend and indemnify StyleSense operators, affiliates, and personnel against reasonable third‑party claims arising from your misuse of the Service, uploads that infringe or unlawfully misuse someone else’s likeness, or breach of these Terms excluding claims caused solely by our gross negligence or wilful misconduct where unlawful to waive.
      </DocSection>

      <DocSection heading="Termination">
        We may suspend or terminate access after serious or repeated breaches. You may discontinue use anytime and sign out/delete account where exposed in UI. Survival sections (IP, disclaimers, limitations, indemnities where enforceable post‑termination) persist as allowed.
      </DocSection>

      <DocSection heading="Governing matters">
        Choice of venue and governing law follow your distributor storefront region unless otherwise published in storefront metadata; attempt good‑faith Feedback resolution before formal disputes where practical.
      </DocSection>

      <DocSection heading="Changes">
        We may revise these Terms materially; continued use after in‑app or storefront notice ordinarily signals acceptance absent stricter regimes (e.g. fresh click‑through where required locally).
      </DocSection>

      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 8, lineHeight: 18 }}>
        Headings summarise topics only no independent legal effect vs body text beyond clarity. Also see our{" "}
        <LegalInlineLink href={PRIVACY_URL}>Privacy Policy</LegalInlineLink>
        . Questions? Profile → Send Feedback.
      </Text>

      <TouchableOpacity onPress={() => Linking.openURL(TERMS_URL)} style={{ marginTop: 12 }} hitSlop={8}>
        <Text style={{ fontSize: 12, color: colors.primary, lineHeight: 18, textDecorationLine: "underline" }}>
          {TERMS_URL}
        </Text>
      </TouchableOpacity>
    </StackDocsScreen>
  );
}
