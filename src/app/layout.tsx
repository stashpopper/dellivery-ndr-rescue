import type {Metadata} from "next";
import Link from "next/link";
import "./globals.css";
export const metadata:Metadata={title:"Dellivery NDR Rescue",description:"Multilingual NDR recovery workspace and operations console"};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><div className="app-shell"><header className="topbar"><Link href="/" className="brandmark"><span className="brand-icon">D</span><span>Dellivery<span className="brand-muted"> / NDR Rescue</span></span></Link><nav><Link href="/">Ops Console</Link><Link href="/chat">Customer Chat</Link><Link href="/brands">Brands</Link><Link href="/eval">Evaluation</Link></nav><div className="top-status"><span className="status-dot"/> Sandbox ready</div></header><main>{children}</main><footer className="footer">Forward Deployed Engineering · India AI Open Round 2 <span>Local-first pilot workspace</span></footer></div></body></html>;
}
