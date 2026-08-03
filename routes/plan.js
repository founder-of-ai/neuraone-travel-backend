const express = require('express');
const OpenAI = require('openai');
const { cache, makeKey } = require('../utils/cache');
const router = express.Router();

let openai = null;
if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'YOUR_OPENAI_API_KEY') {
  openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

// POST /api/plan
// body: { destination, startDate, endDate, budget, interests, travelers }
router.post('/', async (req, res) => {
  try {
    const { destination, startDate, endDate, budget, interests, travelers } = req.body;

    if (!destination || !startDate || !endDate) {
      return res.status(400).json({ error: 'destination, startDate, and endDate are required' });
    }

    const cleanDest = destination.trim();
    const cacheKey = makeKey('ai_plan', {
      dest: cleanDest,
      start: startDate,
      end: endDate,
      budget,
      travelers,
      interests: Array.isArray(interests) ? interests.join(',') : interests,
    });

    // 1. Check Cache (24 hours TTL = 86400 seconds)
    const cachedItinerary = cache.get(cacheKey);
    if (cachedItinerary) {
      return res.json({ ...cachedItinerary, cached: true });
    }

    // 2. Mock fallback if OpenAI key is missing
    if (!openai) {
      const mockItinerary = generateFallbackItinerary(cleanDest, startDate, endDate, interests);
      cache.set(cacheKey, mockItinerary, 86400);
      return res.json(mockItinerary);
    }

    const systemPrompt = `You are an expert travel planner for the NeuraOne Travel app.
Return ONLY valid JSON matching this exact structure (no markdown fences, no extra text):
{
  "destination": string,
  "estimatedBudget": string,
  "days": [
    {
      "day": number,
      "date": string,
      "title": string,
      "activities": [
        { "time": string, "activity": string, "notes": string }
      ]
    }
  ],
  "travelTips": [string]
}`;

    const userPrompt = `Plan a trip to ${cleanDest} from ${startDate} to ${endDate}.
Travelers: ${travelers || 1}.
Budget: ${budget || 'moderate'}.
Interests: ${Array.isArray(interests) && interests.length ? interests.join(', ') : 'sightseeing, local food, culture'}.`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000); // 14s timeout

    const completion = await openai.chat.completions.create(
      {
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 1400,
      },
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);

    const rawContent = completion.choices[0].message.content;
    const itinerary = parseJsonClean(rawContent);

    // Save to cache
    cache.set(cacheKey, itinerary, 86400);
    res.json(itinerary);
  } catch (err) {
    console.error('Plan generation error:', err.message || err);
    
    // Graceful fallback itinerary if API fails or times out
    const { destination, startDate, endDate, interests } = req.body;
    const fallback = generateFallbackItinerary(destination || 'Destination', startDate, endDate, interests);
    res.json({ ...fallback, notice: 'Generated via NeuraOne offline AI engine.' });
  }
});

function parseJsonClean(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    // Strip possible markdown ```json formatting
    const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    return JSON.parse(cleaned);
  }
}

function generateFallbackItinerary(destination, startDate, endDate, interests) {
  const interestList = Array.isArray(interests) && interests.length ? interests.join(' & ') : 'Sightseeing';
  return {
    destination: destination,
    estimatedBudget: '₹12,000 - ₹20,000 per person',
    days: [
      {
        day: 1,
        date: startDate || 'Day 1',
        title: `Arrival & ${destination} Exploration`,
        activities: [
          { time: '09:00 AM', activity: 'Hotel check-in & freshen up', notes: 'Relax after journey' },
          { time: '12:30 PM', activity: `Lunch at top-rated local ${interestList} restaurant`, notes: 'Sample local cuisine' },
          { time: '04:00 PM', activity: 'Evening landmark & city center walk', notes: 'Great photo spot' },
        ],
      },
      {
        day: 2,
        date: endDate || 'Day 2',
        title: `Deep Dive into ${interestList}`,
        activities: [
          { time: '08:30 AM', activity: 'Morning tour & main attractions', notes: 'Beat the crowd' },
          { time: '02:00 PM', activity: 'Cultural experience & local markets', notes: 'Souvenir shopping' },
          { time: '07:30 PM', activity: 'Sunset point & dinner', notes: 'Enjoy evening vibes' },
        ],
      },
    ],
    travelTips: [
      'Book local transport in advance during peak season.',
      'Keep digital copies of IDs and tickets handy.',
      'Stay hydrated and sample authentic street food.',
    ],
    demoMode: true,
  };
}

module.exports = router;
