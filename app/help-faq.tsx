import React from "react";
import { Text } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import StackDocsScreen, { FAQItem } from "@/components/StackDocsScreen";

export default function HelpFAQScreen() {
  const { colors } = useTheme();
  return (
    <StackDocsScreen title="Help & FAQ" subtitle="Quick answers about StyleSense AI" bannerPlacement="help_faq">
      <Text style={{ fontSize: 12, color: colors.textMuted, marginBottom: 20, lineHeight: 18 }}>
        Last updated January 2026. For anything not listed here, use Send Feedback in Profile we read every note.
      </Text>

      <FAQItem
        question="How do I get an outfit analysis?"
        answer="Open Analyze, add or capture a photo of your outfit, optionally add style preferences under Profile → Style Preferences, then run analysis. You'll get scores, strengths, improvements, colors, fit notes, hair ideas, alternatives, and shoppable cues."
      />
      <FAQItem
        question="What is Wardrobe for?"
        answer="Save pieces you scan or photograph so the app can organise them by category and remember them across sessions when synced with your account. Stacks from multi-item photos open in a spread view tap through to inspect each piece."
      />
      <FAQItem
        question="Celebrity Match & try-on what does it do?"
        answer="Pick a celebrity look and your photo to generate a styled try-on preview plus written feedback on compatibility, vibe, colours, fit, and tips without changing how your face appears in the edited image unless the flow explicitly mentions hair or outfit overlap."
      />
      <FAQItem
        question="Hair Try-On in Profile?"
        answer="Requires a saved profile photo. Choose a preset or describe a hairstyle; AI updates only the hair while keeping your face and background unchanged. Tap the AFTER image for an interactive 3D-style view (rotate, mirror, 180°) to judge the cut from multiple angles."
      />
      <FAQItem
        question="Notifications on Android (Expo Go vs dev build)?"
        answer="Your in-app Notification Inbox always works in Expo Go. Device alerts on Android require a custom development or production build — Expo Go removed push/notification support in SDK 53+. From your project machine run: bun run build:dev:android, install the APK, then bun run start:dev and open the dev build (not Expo Go)."
      />
      <FAQItem
        answer="Premium features (where applicable) are explained in-app when you're prompted. Saved analyses lets you revisit past outfit reports from Profile when logged in."
      />
      <FAQItem
        question="Photos not saving or analysing?"
        answer="Grant camera / photo library permission when prompted, check connectivity, retry once, then use Send Feedback with your device OS version if it keeps failing."
      />
      <FAQItem
        question="Privacy basics?"
        answer="See Privacy Policy from Profile for details on profile data, cloud sync where enabled, and your choices. You're in control of your profile photo and what you analyse."
      />
    </StackDocsScreen>
  );
}
