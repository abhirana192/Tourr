import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type EmailSettingsStatus = { configured: boolean; email: string };
type EmailSettingsResponse = { success: boolean; error?: string; email?: string };

declare global {
  interface Window {
    desktopEmail?: {
      getSettings: () => Promise<EmailSettingsStatus>;
      saveSettings: (settings: { email: string; password: string }) => Promise<EmailSettingsResponse>;
      testSettings: (settings: { email: string; password: string }) => Promise<EmailSettingsResponse>;
    };
  }
}

export default function EmailSettings() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [configured, setConfigured] = useState(false);
  const [desktopAvailable, setDesktopAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const desktopEmail = window.desktopEmail;
    setDesktopAvailable(Boolean(desktopEmail));
    if (!desktopEmail) {
      setLoading(false);
      return;
    }
    desktopEmail.getSettings()
      .then((result) => {
        setEmail(result.email);
        setConfigured(result.configured);
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Could not load email settings"))
      .finally(() => setLoading(false));
  }, []);

  const settings = () => ({ email: email.trim(), password });

  const saveSettings = async () => {
    if (!window.desktopEmail) return;
    setSaving(true);
    try {
      const result = await window.desktopEmail.saveSettings(settings());
      if (!result.success) throw new Error(result.error || "Could not save email settings");
      setConfigured(true);
      setEmail(result.email || email.trim());
      setPassword("");
      toast.success("Email settings saved securely");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save email settings");
    } finally {
      setSaving(false);
    }
  };

  const testSettings = async () => {
    if (!window.desktopEmail) return;
    setTesting(true);
    try {
      const result = await window.desktopEmail.testSettings(settings());
      if (!result.success) throw new Error(result.error || "Gmail connection failed");
      toast.success("Gmail connection successful");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gmail connection failed");
    } finally {
      setTesting(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-72px)] bg-slate-100 px-4 py-8">
      <section className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Email Settings</h1>
        <p className="mt-1 text-sm text-slate-600">Configure Gmail for invoice emails and app notifications.</p>

        {!desktopAvailable ? (
          <p className="mt-6 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Email settings can only be configured in the Windows desktop app.</p>
        ) : loading ? (
          <p className="mt-6 text-sm text-slate-500">Loading email settings…</p>
        ) : (
          <div className="mt-6 space-y-5">
            <div>
              <label htmlFor="gmail-email" className="mb-1 block text-sm font-medium text-slate-700">Gmail address</label>
              <Input id="gmail-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@gmail.com" />
            </div>
            <div>
              <label htmlFor="gmail-app-password" className="mb-1 block text-sm font-medium text-slate-700">Gmail app password</label>
              <Input id="gmail-app-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={configured ? "Saved securely; leave blank to keep it" : "Enter a Gmail app password"} />
              <p className="mt-1 text-xs text-slate-500">Use a Gmail app password, not your regular Gmail password. App passwords require 2-Step Verification on the Google account.</p>
            </div>
            <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">{configured ? `Email is configured for ${email}. The password is encrypted on this PC.` : "Email is not configured on this PC yet."}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={saveSettings} disabled={saving || !email.trim() || (!configured && !password.trim())}>{saving ? "Saving…" : "Save settings"}</Button>
              <Button variant="outline" onClick={testSettings} disabled={testing || !email.trim() || (!configured && !password.trim())}>{testing ? "Testing…" : "Test connection"}</Button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
