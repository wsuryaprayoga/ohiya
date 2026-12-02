import { type ReactNode, useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from "@clerk/react";
import { shadcn } from "@clerk/themes";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import { Link, Redirect, Route, Switch, useLocation, Router as WouterRouter } from "wouter";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false } },
});
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL || undefined;
const stripBase = (path: string) => basePath && path.startsWith(basePath) ? path.slice(basePath.length) || "/" : path;

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: { logoPlacement: "inside" as const, logoLinkUrl: basePath || "/", logoImageUrl: `${window.location.origin}${basePath}/ohiya-logo.png` },
  variables: {
    colorPrimary: "#0789a0", colorForeground: "#19283d", colorMutedForeground: "#667586",
    colorDanger: "#bd3f38", colorBackground: "#fffefa", colorInput: "#f5f7f7",
    colorInputForeground: "#19283d", colorNeutral: "#19283d", fontFamily: "DM Sans, sans-serif", borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center", cardBox: "bg-[#fffefa] rounded-2xl w-[440px] max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none", footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[#19283d] font-bold", headerSubtitle: "text-[#667586]", socialButtonsBlockButtonText: "text-[#19283d]",
    formFieldLabel: "text-[#26384b] font-semibold", footerActionLink: "text-[#087e92] font-semibold", footerActionText: "text-[#667586]",
    dividerText: "text-[#667586]", identityPreviewEditButton: "text-[#087e92]", formFieldSuccessText: "text-emerald-700", alertText: "text-[#26384b]",
    logoBox: "mb-4", logoImage: "max-h-12 object-contain", socialButtonsBlockButton: "border-[#d9e1e3] bg-white hover:bg-[#f1f8f8]",
    formButtonPrimary: "bg-[#0789a0] hover:bg-[#067487] text-white", formFieldInput: "border-[#d9e1e3] bg-[#f5f7f7] text-[#19283d]",
    footerAction: "border-t border-[#e3e8e8]", dividerLine: "bg-[#d9e1e3]", alert: "border-[#e7b9b2] bg-[#fff5f3]",
    otpCodeFieldInput: "border-[#d9e1e3] text-[#19283d]", formFieldRow: "gap-1", main: "text-[#19283d]",
  },
};

function Home() {
  return <main className="relative flex min-h-[100dvh] items-center overflow-hidden bg-background px-6 py-16">
    <div className="pointer-events-none absolute -right-32 -top-36 size-[520px] rounded-full bg-primary/5" />
    <div className="pointer-events-none absolute -bottom-56 left-[35%] size-[520px] rounded-full border border-primary/10" />
    <div className="relative mx-auto grid w-full max-w-6xl items-center gap-16 lg:grid-cols-[1.1fr_.9fr]">
      <div><img src={`${import.meta.env.BASE_URL}ohiya-logo.png`} alt="Ohiya!" className="mb-10 h-14 w-auto object-contain object-left" />
        <p className="mb-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.22em] text-primary"><span className="size-2 rounded-full bg-primary" /> Ruang administrasi privat</p>
        <h1 className="max-w-2xl font-display text-5xl font-extrabold leading-[1.04] tracking-[-.055em] sm:text-6xl">Memahami kebiasaan hidrasi, <span className="text-primary">dengan menghormati privasi.</span></h1>
        <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground">Ohiya Admin menampilkan analitik agregat dari pengguna yang secara sukarela menyetujui berbagi data. Tidak ada profil individu atau data hidrasi mentah di sini.</p>
        <div className="mt-9 flex flex-wrap items-center gap-3"><Link href="/sign-in" className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-transform hover:-translate-y-0.5">Masuk sebagai admin</Link><span className="text-xs text-muted-foreground">Akses hanya untuk administrator terotorisasi.</span></div>
      </div>
      <div className="relative rounded-[28px] border border-border bg-card p-6 sm:p-8">
        <div className="mb-8 flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-primary">Privasi terlebih dahulu</p><h2 className="mt-2 font-display text-2xl font-extrabold">Data yang aman secara desain</h2></div><div className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary"><span className="text-lg">01</span></div></div>
        <div className="space-y-5">{[["01", "Hanya dengan persetujuan", "Analitik bersumber dari pengguna yang memilih untuk berpartisipasi."], ["02", "Ringkasan agregat", "Dasbor menyajikan tren hidrasi, segmen profil, dan metrik bisnis gabungan."], ["03", "Tanpa catatan individu", "Tidak menampilkan identitas, riwayat minum individu, umur persis, atau lokasi GPS."]].map(([index, title, copy]) => <div key={index} className="flex gap-4 border-t border-border pt-5"><span className="font-mono text-xs text-primary">{index}</span><div><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{copy}</p></div></div>)}</div>
      </div>
    </div>
  </main>;
}
function AuthLoading() { return <main className="grid min-h-[100dvh] place-items-center bg-background text-sm text-muted-foreground">Memeriksa akses…</main>; }
function HomeRoute() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <AuthLoading />;
  return isSignedIn ? <Redirect to="/dashboard" /> : <Home />;
}
function DashboardRoute() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <AuthLoading />;
  return isSignedIn ? <Dashboard /> : <Redirect to="/" />;
}
function SignInPage() {
  return <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-8"><div className="w-full max-w-5xl rounded-[28px] border border-border bg-card p-5 sm:p-10"><div className="mb-7 text-center"><img src={`${import.meta.env.BASE_URL}ohiya-logo.png`} alt="Ohiya!" className="mx-auto h-10 w-auto" /><p className="mt-3 text-sm text-muted-foreground">Masuk ke ruang analitik privat Ohiya.</p></div><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div></div>;
}
function SignUpPage() {
  return <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-8"><div className="w-full max-w-5xl rounded-[28px] border border-border bg-card p-5 sm:p-10"><div className="mb-7 text-center"><img src={`${import.meta.env.BASE_URL}ohiya-logo.png`} alt="Ohiya!" className="mx-auto h-10 w-auto" /><p className="mt-3 text-sm text-muted-foreground">Buat akun untuk mengakses Ohiya Admin.</p></div><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div></div>;
}
function CacheInvalidator() {
  const { addListener } = useClerk();
  const client = useQueryClient();
  const previous = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }: { user?: { id?: string } | null }) => {
      const userId = user?.id ?? null;
      if (previous.current !== undefined && previous.current !== userId) client.clear();
      previous.current = userId;
    });
    return unsubscribe;
  }, [addListener, client]);
  return null;
}
function RoutedBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}
function Routes() {
  const [, setLocation] = useLocation();
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={clerkAppearance}
    signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`}
    localization={{ signIn: { start: { title: "Selamat datang kembali", subtitle: "Masuk untuk mengakses Ohiya Admin" } }, signUp: { start: { title: "Buat akun", subtitle: "Akses administrator dikelola secara terpisah" } } }}
    routerPush={(to: string) => setLocation(stripBase(to))} routerReplace={(to: string) => setLocation(stripBase(to), { replace: true })}>
    <QueryClientProvider client={queryClient}><CacheInvalidator /><RoutedBoundary><Switch>
      <Route path="/" component={HomeRoute} />
      <Route path="/dashboard" component={DashboardRoute} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route component={NotFound} />
    </Switch></RoutedBoundary></QueryClientProvider>
  </ClerkProvider>;
}
function App() {
  if (!clerkPubKey) throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
  return <TooltipProvider><WouterRouter base={basePath}><Routes /></WouterRouter><Toaster /></TooltipProvider>;
}

export default App;
