import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, Bot, Gift, Megaphone, Sparkles } from 'lucide-react'
import './ai/ai-tools.css'

export function CustomerAiServiceView() {
  const navigate = useNavigate()

  const tools = [
    {
      icon: Gift,
      iconBg: '#dbe7fd',
      iconColor: '#3b82f6',
      title: 'Generate Offer',
      description:
        '10 scroll-stopping Instagram Reels offers with comment-to-DM calls to action, tailored to your business, category and target month.',
      badge: '10 offers · Instagram Reels',
      path: '/customers/ai-service/generate-offer',
    },
    {
      icon: Megaphone,
      iconBg: '#d3e2fd',
      iconColor: '#2563eb',
      title: 'Meta Ads Script',
      description:
        'A 66-second direct-to-camera video ad script with hook, problem, solution, offer, CTA, director’s note and hook variants.',
      badge: '66 sec · Multi-language',
      path: '/customers/ai-service/meta-ads-script',
    },
  ]

  return (
    <div className="cdb-view ai-view">
      <div className="ai-hub-head">
        <div className="ai-hub-title-row">
          <div className="ai-hub-title-icon">
            <Bot size={18} />
          </div>
          <h1>AI Copywriting &amp; Growth Services</h1>
        </div>
        <p>
          Publish-ready marketing copy, hooks and promotions created exclusively for your business
          in seconds.
        </p>
      </div>

      <div className="ai-hub-grid">
        {tools.map((tool) => {
          const IconComp = tool.icon
          return (
            <button
              key={tool.title}
              type="button"
              className="ai-hub-card"
              onClick={() => navigate({ to: tool.path })}
            >
              <span className="ai-hub-card-body">
                <span className="ai-hub-card-top">
                  <span
                    className="ai-hub-card-icon"
                    style={{ background: tool.iconBg, color: tool.iconColor }}
                  >
                    <IconComp size={26} />
                  </span>
                  <span className="ai-hub-card-arrow">
                    <ArrowRight size={18} />
                  </span>
                </span>
                <span className="ai-hub-card-title">{tool.title}</span>
                <span className="ai-hub-card-desc">{tool.description}</span>
              </span>
              <span>
                <span className="ai-hub-badge">
                  <Sparkles size={12} />
                  {tool.badge}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="ai-hub-tip">
        Tip: Provide clear business details for sharper, higher-converting copy.
      </div>
    </div>
  )
}
