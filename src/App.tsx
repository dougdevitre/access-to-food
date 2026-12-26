import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import ScrollToTop from './components/ScrollToTop';

// Lazy load pages for better initial load performance
const Home = lazy(() => import('./pages/Home'));
const Pantries = lazy(() => import('./pages/Pantries'));
const FoodNearStop = lazy(() => import('./pages/FoodNearStop'));
const Events = lazy(() => import('./pages/Events'));
const Volunteer = lazy(() => import('./pages/Volunteer'));
const Donate = lazy(() => import('./pages/Donate'));
const NeedFood = lazy(() => import('./pages/NeedFood'));
const Snap = lazy(() => import('./pages/Snap'));
const Resources = lazy(() => import('./pages/Resources'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Scanner = lazy(() => import('./pages/Scanner'));
const CommandCenter = lazy(() => import('./pages/CommandCenter'));
const SortShift = lazy(() => import('./pages/SortShift'));

// Loading fallback
const PageLoader = () => (
  <div role="status" className="flex items-center justify-center min-h-[50vh]">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600" aria-hidden="true"></div>
    <span className="sr-only">Loading…</span>
  </div>
);

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="need-food" element={<NeedFood />} />
            <Route path="pantries" element={<Pantries />} />
            <Route path="food-near-a-stop" element={<FoodNearStop />} />
            <Route path="events" element={<Events />} />
            <Route path="volunteer" element={<Volunteer />} />
            <Route path="donate" element={<Donate />} />
            <Route path="snap" element={<Snap />} />
            <Route path="resources" element={<Resources />} />
            <Route path="assistant" element={<Assistant />} />
            <Route path="scanner" element={<Scanner />} />
            <Route path="dashboard" element={<CommandCenter />} />
            <Route path="sortshift" element={<SortShift />} />
          </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
