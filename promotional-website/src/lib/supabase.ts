export interface EarlyAccessRegistration {
  id?: string;
  full_name: string;
  email: string;
  mobile_number?: string | null;
  country: string;
  interests: string[];
  privacy_consent: boolean;
  marketing_consent: boolean;
  registration_source?: string;
  created_at?: string;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseUrl.startsWith("http") &&
    !supabaseUrl.includes("your-project-id") &&
    !supabaseUrl.includes("your-project.supabase.co") &&
    supabaseKey &&
    supabaseKey !== "your-supabase-service-role-key" &&
    supabaseKey !== "your-supabase-anon-key"
);

// Fallback in-memory registration store when Supabase is not active
const inMemoryRegistrations: EarlyAccessRegistration[] = [];

/**
 * Checks whether an email is already registered.
 */
export async function checkEmailExists(email: string): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();

  if (!isSupabaseConfigured) {
    return inMemoryRegistrations.some(
      (r) => r.email.toLowerCase() === normalizedEmail
    );
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/early_access_registrations?email=eq.${encodeURIComponent(
        normalizedEmail
      )}&select=id`,
      {
        headers: {
          apikey: supabaseKey!,
          Authorization: `Bearer ${supabaseKey!}`,
        },
      }
    );
    if (!res.ok) return false;
    const data = await res.json();
    return Array.isArray(data) && data.length > 0;
  } catch (err) {
    console.error("[Supabase] Connection error during checkEmailExists:", err);
    return false;
  }
}

/**
 * Inserts a new early access registration record.
 */
export async function insertRegistration(
  reg: EarlyAccessRegistration
): Promise<{ success: boolean; data?: any; error?: string; isDuplicate?: boolean }> {
  const normalizedEmail = reg.email.trim().toLowerCase();

  if (!isSupabaseConfigured) {
    const record = {
      ...reg,
      id: `ea_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      email: normalizedEmail,
      created_at: new Date().toISOString(),
    };
    inMemoryRegistrations.push(record);
    console.log(`[EarlyAccess Registered] ${record.email} (${record.full_name})`);
    return { success: true, data: record };
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/early_access_registrations`,
      {
        method: "POST",
        headers: {
          apikey: supabaseKey!,
          Authorization: `Bearer ${supabaseKey!}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          ...reg,
          email: normalizedEmail,
          created_at: new Date().toISOString(),
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, error: errText };
    }

    const data = await res.json();
    return { success: true, data: data?.[0] };
  } catch (err: any) {
    console.error("[Supabase] Insert error:", err);
    return { success: false, error: err.message };
  }
}
