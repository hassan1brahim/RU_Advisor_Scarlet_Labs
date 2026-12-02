import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google"

import { Providers } from "@/atlas/components/providers"
import { ThemeProvider } from "@/atlas/components/theme-provider"
import "@/atlas/app/globals.css"

const plusJakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap", variable: "--font-plus-jakarta" })
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], display: "swap", variable: "--font-jetbrains" })

export default function PlannerLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`} style={{ colorScheme: "dark", minHeight: "100vh" }}>
      <ThemeProvider defaultTheme="dark">
        <Providers>{children}</Providers>
      </ThemeProvider>
    </div>
  )
}
