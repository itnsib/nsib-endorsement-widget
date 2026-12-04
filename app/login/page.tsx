/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import { WIDGET_TITLE } from "@/lib/widget-id";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <LoginForm title={WIDGET_TITLE} />;
}
