import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import Layout, { NavTab } from '@/components/Layout';
import ExecutiveOverviewView from '@/components/views/ExecutiveOverviewView';
import DataIngestionView from '@/components/views/DataIngestionView';
import ProductPortfolioView from '@/components/views/ProductPortfolioView';
import PackagingDigitalTwinView from '@/components/views/PackagingDigitalTwinView';
import DataQualityEngineView from '@/components/views/DataQualityEngineView';
import PPWRAssessmentView from '@/components/views/PPWRAssessmentView';
import CircularityIntelligenceView from '@/components/views/CircularityIntelligenceView';
import RecyclabilityView from '@/components/views/RecyclabilityView';
import RecycledContentReadinessView from '@/components/views/RecycledContentReadinessView';
import PackagingMinimizationView from '@/components/views/PackagingMinimizationView';
import CarbonFootprintView from '@/components/views/CarbonFootprintView';
import SupplierManagementView from '@/components/views/SupplierManagementView';
import RefillReuseView from '@/components/views/RefillReuseView';
import AIDiagnosticCardsView from '@/components/views/AIDiagnosticCardsView';
import WhatIfSimulatorView from '@/components/views/WhatIfSimulatorView';
import ComplianceRoadmapView from '@/components/views/ComplianceRoadmapView';
import AuditGovernanceView from '@/components/views/AuditGovernanceView';
import PlatformSettingsView from '@/components/views/PlatformSettingsView';
import VisionAIView from '@/components/views/VisionAIView';
import { Package, Loader2 } from 'lucide-react';
import HomePage from '@/components/HomePage';

export default function Home() {
  const { isAuthenticated, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<NavTab>('overview');
  const [selectedProductId, setSelectedProductId] = useState<number>(1);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center shadow-lg shadow-emerald-900/50 mb-4 animate-pulse">
          <Package className="w-7 h-7 text-white" />
        </div>
        <div className="flex items-center gap-2 text-slate-400 text-sm font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
          <span>Loading PACKIQ AI workspace...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <HomePage />;
  }

  const renderContent = () => {
    switch (currentTab) {
      case 'overview':
        return (
          <ExecutiveOverviewView
            onNavigate={setCurrentTab}
            onSelectProduct={setSelectedProductId}
          />
        );
      case 'vision-ai':
        return <VisionAIView />;
      case 'ingestion':
        return <DataIngestionView />;
      case 'portfolio':
        return (
          <ProductPortfolioView
            onSelectProduct={(id) => {
              setSelectedProductId(id);
              setCurrentTab('digital-twin');
            }}
            onNavigate={setCurrentTab}
          />
        );
      case 'digital-twin':
        return (
          <PackagingDigitalTwinView
            productId={selectedProductId}
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'data-quality':
        return <DataQualityEngineView onNavigate={setCurrentTab} />;
      case 'ppwr':
        return (
          <PPWRAssessmentView
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'circularity':
        return (
          <CircularityIntelligenceView
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'recyclability':
        return (
          <RecyclabilityView
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'recycled-content':
        return (
          <RecycledContentReadinessView
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'minimization':
        return (
          <PackagingMinimizationView
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'carbon':
        return (
          <CarbonFootprintView
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'suppliers':
        return <SupplierManagementView />;
      case 'refill-reuse':
        return (
          <RefillReuseView
            onSelectProduct={setSelectedProductId}
            onNavigate={setCurrentTab}
          />
        );
      case 'diagnostics':
        return <AIDiagnosticCardsView onNavigate={setCurrentTab} />;
      case 'simulator':
        return <WhatIfSimulatorView defaultProductId={selectedProductId} />;
      case 'roadmap':
        return <ComplianceRoadmapView onNavigate={setCurrentTab} />;
      case 'audit':
        return <AuditGovernanceView />;
      case 'settings':
        return <PlatformSettingsView />;
      default:
        return (
          <ExecutiveOverviewView
            onNavigate={setCurrentTab}
            onSelectProduct={setSelectedProductId}
          />
        );
    }
  };

  return (
    <Layout
      currentTab={currentTab}
      onSelectTab={setCurrentTab}
      selectedProductId={selectedProductId}
      onSelectProduct={setSelectedProductId}
    >
      {renderContent()}
    </Layout>
  );
}
