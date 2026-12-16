/**
 * Defines the unified 5-tab SuperAdmin Live Control Panel dashboard layout
 * for BumiWarga web application administration and multi-kelurahan operations.
 * @class
 */
class SuperAdminDashboard {
  /**
   * Returns the complete dashboard configuration including tabs and widgets.
   * @returns {Object} Dashboard manifest.
   */
  static getDefinition() {
    return {
      id: 'SUPER_ADMIN_CONTROL_PLANE',
      title: 'BumiWarga SuperAdmin Live Control Panel',
      allowedRoles: ['SUPER_ADMIN', 'SystemAdministrator', 'ADMINISTRATOR'],
      tabs: [
        {
          id: 'live_overview',
          title: 'Live Overview & Resource',
          permission: 'adminpanel.overview.view',
          widgets: [
            { id: 'sa_system_status', title: 'Status Kesehatan Web App', type: 'status_indicator', dataSource: 'SuperAdminPanelService.getLiveOverview', dataKey: 'systemHealth.status' },
            { id: 'sa_memory_usage', title: 'Penggunaan Memory Server', type: 'gauge', dataSource: 'SuperAdminPanelService.getLiveOverview', dataKey: 'systemHealth.memory' },
            { id: 'sa_disk_usage', title: 'Penggunaan Hard Disk & Storage', type: 'gauge', dataSource: 'SuperAdminPanelService.getLiveOverview', dataKey: 'systemHealth.disk' },
            { id: 'sa_cpu_uptime', title: 'CPU & Uptime Server', type: 'scorecard', dataSource: 'SuperAdminPanelService.getLiveOverview', dataKey: 'systemHealth.cpu' },
            { id: 'sa_online_count', title: 'User Online Live', type: 'scorecard', dataSource: 'SuperAdminPanelService.getLiveOverview', dataKey: 'onlineUsers.onlineCount' },
            { id: 'sa_kelurahan_total', title: 'Total Kelurahan & Status Onboarding', type: 'scorecard', dataSource: 'SuperAdminPanelService.getLiveOverview', dataKey: 'kelurahanOverview' }
          ]
        },
        {
          id: 'live_activity',
          title: 'Live Activity & Online Users',
          permission: 'adminpanel.activity.view',
          widgets: [
            { id: 'sa_online_users_table', title: 'Daftar User Online Saat Ini', type: 'table', dataSource: 'SuperAdminPanelService.getLiveActivityAndOnlineUsers', dataKey: 'onlineUsers.users', actions: ['forceLogoutUser'] },
            { id: 'sa_activity_stream', title: 'Stream Aktivitas Web BumiWarga', type: 'live_feed', dataSource: 'SuperAdminPanelService.getLiveActivityAndOnlineUsers', dataKey: 'recentActivity' }
          ]
        },
        {
          id: 'kelurahan_management',
          title: 'Kelola Kelurahan & Implementasi',
          permission: 'adminpanel.kelurahan.manage',
          widgets: [
            { id: 'sa_kelurahan_onboarding_table', title: 'Progress Onboarding Kelurahan (Kode Kemendagri)', type: 'table', dataSource: 'SuperAdminPanelService.getLiveOverview', dataKey: 'kelurahanOverview.kelurahanList', actions: ['bootstrapNewKelurahan', 'updateKelurahanModules'] }
          ]
        },
        {
          id: 'stakeholder_assist',
          title: 'Stakeholder Manager (NIP / No. KK)',
          permission: 'adminpanel.stakeholder.assist',
          widgets: [
            { id: 'sa_bulk_stakeholder_tool', title: 'Bantu Import Massal Stakeholder & Reset Password', type: 'action_panel', dataSource: 'SuperAdminPanelService.assistDryRunStakeholders', actions: ['assistDryRunStakeholders', 'assistProvisionStakeholders', 'resetUserPassword'] }
          ]
        },
        {
          id: 'documents_and_errors',
          title: 'Transaksi Dokumen & Error Logs',
          permission: 'adminpanel.document.monitor',
          widgets: [
            { id: 'sa_document_kpi', title: 'Ringkasan Dokumen Berhasil vs Gagal', type: 'summary_card', dataSource: 'SuperAdminPanelService.getDocumentMonitor', dataKey: 'summary' },
            { id: 'sa_document_failed_queue', title: 'Antrian Dokumen Gagal Teknis (Retry)', type: 'table', dataSource: 'SuperAdminPanelService.getDocumentMonitor', dataKey: 'failedQueue', actions: ['retryFailedDocument'] },
            { id: 'sa_error_tracker', title: 'Error & Bug Tracker Terkelompok', type: 'table', dataSource: 'SuperAdminPanelService.getErrorLogs', dataKey: 'errors', actions: ['updateBugStatus'] }
          ]
        }
      ]
    };
  }
}

module.exports = { SuperAdminDashboard };
