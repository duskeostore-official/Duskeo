import { useEffect, useState } from 'react'
import { CAMPAIGN_COLLECTIONS, collectionHref } from '../../data/campaignCollections'
import { loadStorefrontContent, type StorefrontContent } from '../../lib/storefront'
import { sanitizeHref, sanitizeImageUrl } from '../../lib/url'
import './CampaignPage.css'

export function CampaignPage({ slug }: { slug: string }) {
  const key = `campaign-${slug}`
  const [campaign, setCampaign] = useState<StorefrontContent | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void loadStorefrontContent().then(({ data }) => {
      if (!active) return
      setCampaign(data.find((item) => item.key === key && item.active) ?? null)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [key])

  if (loading) {
    return (
      <main className="page-loading" aria-label="Loading campaign">
        <span className="loading-spinner" aria-hidden="true" />
      </main>
    )
  }

  if (!campaign) {
    return <main className="page-loading">CAMPAIGN NOT AVAILABLE</main>
  }

  const collection = CAMPAIGN_COLLECTIONS.find((item) => item.campaignKey === key)
  if (collection) {
    return (
      <main className="campaign-page campaign-page-promo">
        <img
          className="campaign-page-artwork"
          src={sanitizeImageUrl(campaign.image_url, collection.image)}
          alt={`${collection.title} — ${collection.subtitle}. ${collection.description}`}
        />
        <div className="campaign-page-actions">
          <a className="outline" href={collectionHref(collection.slug)}>SHOP NOW →</a>
          <a className="campaign-page-back" href="#top">BACK TO DUSKEO</a>
        </div>
      </main>
    )
  }

  const safeImage = sanitizeImageUrl(campaign.image_url)
  const safeLink = sanitizeHref(campaign.link_url, '')

  return (
    <main className="campaign-page">
      <section className="campaign-page-hero" style={safeImage ? { backgroundImage: `url("${safeImage}")` } : undefined}>
        <div>
          <p>{campaign.eyebrow}</p>
          <h1>{campaign.title}</h1>
          {campaign.body && <p>{campaign.body}</p>}
          {safeLink && <a className="outline" href={safeLink}>EXPLORE</a>}
        </div>
      </section>
    </main>
  )
}
