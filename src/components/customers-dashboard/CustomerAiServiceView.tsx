import { useNavigate } from '@tanstack/react-router'
import { Bot, Gift, Megaphone, ArrowRight, Sparkles } from 'lucide-react'

export function CustomerAiServiceView() {
  const navigate = useNavigate()

  const tools = [
    {
      icon: Gift,
      iconBg: '#dbe7fd',
      iconColor: '#3b82f6',
      title: 'Generate Offer',
      description: '10 scroll-stopping WhatsApp & Instagram DM offers, tailored to your business, category and target month.',
      badge: '10 offers · 5 sec',
      path: '/customers/ai-service/generate-offer',
    },
    {
      icon: Megaphone,
      iconBg: '#d3e2fd',
      iconColor: '#2563eb',
      title: 'Meta Ads Script',
      description: 'A 60-second direct-to-camera video ad script with hook, problem agitation, solution proof & CTA.',
      badge: 'Multi-language (Hindi/English)',
      path: '/customers/ai-service/meta-ads-script',
    },
  ]

  return (
    <div
      style={{
        padding: '32px 36px',
        minHeight: 'calc(100vh - 64px)',
        background: 'linear-gradient(to bottom right, #ffffff, #eaf1fe)',
      }}
    >
      {/* Heading */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: '#d3e2fd',
              color: '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bot size={18} />
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#0f1b2d', margin: 0 }}>
            AI Copywriting & Growth Services
          </h1>
        </div>
        <p style={{ margin: 0, fontSize: '14px', color: '#5f6f84' }}>
          Publish-ready marketing copy, hooks and promotions created exclusively for your business in seconds.
        </p>
      </div>

      {/* Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
          gap: '24px',
          maxWidth: '1000px',
        }}
      >
        {tools.map((tool) => {
          const IconComp = tool.icon

          return (
            <div
              key={tool.title}
              onClick={() => navigate({ to: tool.path })}
              style={{
                background: '#ffffff',
                borderRadius: '20px',
                border: '1px solid #d3e2fd',
                padding: '28px',
                cursor: 'pointer',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
                transition: 'all 0.2s ease',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '220px',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-3px)'
                e.currentTarget.style.boxShadow = '0 12px 20px -5px rgba(37, 99, 235, 0.15)'
                e.currentTarget.style.borderColor = '#bcd2fb'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)'
                e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(0, 0, 0, 0.05)'
                e.currentTarget.style.borderColor = '#d3e2fd'
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '20px' }}>
                  <div
                    style={{
                      width: '52px',
                      height: '52px',
                      borderRadius: '14px',
                      background: tool.iconBg,
                      color: tool.iconColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <IconComp size={26} />
                  </div>

                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: '#eaf1fe',
                      color: '#2563eb',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ArrowRight size={18} />
                  </div>
                </div>

                <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 700, color: '#0f1b2d' }}>
                  {tool.title}
                </h3>
                <p style={{ margin: '0 0 20px 0', fontSize: '13px', color: '#5f6f84', lineHeight: 1.5 }}>
                  {tool.description}
                </p>
              </div>

              <div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: '#d3e2fd',
                    color: '#1d4ed8',
                    fontSize: '11px',
                    fontWeight: 600,
                  }}
                >
                  <Sparkles size={12} />
                  {tool.badge}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <div style={{ marginTop: '36px', textAlign: 'center', color: '#8a99ae', fontSize: '12px' }}>
        Tip: Provide clear business keywords for higher conversion ad copy.
      </div>
    </div>
  )
}
