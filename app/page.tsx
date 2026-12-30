import Navbar from '@/components/landing/navbar';
import Hero from '@/components/landing/hero';
import About from '@/components/landing/about';
import Investments from '@/components/landing/investments';
import HowItWorks from '@/components/landing/how-it-works';
import FAQ from '@/components/landing/faq';
import Footer from '@/components/landing/footer';

export default function Home() {
  return (
    <>
      <Navbar />

      <main id='home' className='min-h-dvh bg-background'>
        <Hero />
        <About />
        <Investments />
        <HowItWorks />
        <FAQ />
      </main>

      <Footer />
    </>
  );
}
