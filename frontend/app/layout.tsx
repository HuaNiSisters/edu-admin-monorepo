"use client";
import { Geist } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import {
  SidebarProvider,
  SidebarTrigger,
  SidebarInset,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ModeToggle } from "@/components/mode-toggle";
import { Toaster } from "@/components/ui/sonner";
import { ErrorProvider } from "@/contexts/ErrorContext";
import { AccountMenu } from "@/components/account-menu";
import { useAuth } from "@/hooks/use-auth";

const geistSans = Geist({
  variable: "--font-geist-sans",
  display: "swap",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { currentUser, isAuthLoading, isUserLoggedIn } = useAuth();
  const loggedIn = isUserLoggedIn();
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.className} antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <SidebarProvider className="fixed inset-0 overflow-hidden">
            {!isAuthLoading && loggedIn && <AppSidebar />}
            <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-background p-5 text-foreground">
                <div className="flex items-center gap-2">
                  {isAuthLoading ? (
                    <div aria-hidden="true" className="h-9 w-36" />
                  ) : loggedIn ? (
                    <SidebarTrigger className="text-foreground hover:bg-black/5 dark:hover:bg-white/10 hover:text-foreground" />
                  ) : (
                    <Link
                      href="/auth/login"
                      className="flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Image
                        src="/peak-tuition-logo.jpeg"
                        alt="Peak Tuition logo"
                        width={36}
                        height={36}
                        className="h-9 w-9 rounded-md object-contain"
                      />
                      <span className="text-base font-semibold tracking-tight">
                        PEAK Tuition Admin Hub
                      </span>
                    </Link>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <ModeToggle />
                  {!isAuthLoading && currentUser && (
                    <AccountMenu user={currentUser} />
                  )}
                </div>
              </div>
              <SidebarInset className="min-h-0 overflow-y-auto">
                <div className="flex min-h-full flex-col">
                  <Toaster />
                  <ErrorProvider>
                    <main className="flex-1 p-10">{children}</main>
                  </ErrorProvider>
                </div>
              </SidebarInset>
            </div>
          </SidebarProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
