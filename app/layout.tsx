import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata={title:'MISPRINT — Two truths. One tiny lie.',description:'A little truth. A little mischief. A multiplayer party game for 3–12 friends.',icons:{icon:'/favicon.svg'}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
