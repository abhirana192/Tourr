export const CUSTOMER_TERMS_SECTIONS = [
  {
    heading: "1. Booking & Customer Responsibility",
    paragraphs: ["Customers are responsible for reviewing all tour descriptions, inclusions, exclusions, schedules, prices, participation requirements, and booking conditions before confirming their reservations. JiGuang Tour is not responsible for losses or additional expenses resulting from incorrect booking information or customer misunderstandings of clearly disclosed information."],
  },
  {
    heading: "2. Aurora Viewing Arrangements",
    paragraphs: ["JiGuang Tour offers a flexible aurora viewing experience through campsite viewing, aurora chasing, or a combination of both. JiGuang Tour has sole operational discretion to determine the viewing method, location, route, and arrangements based on weather, aurora forecasts, road conditions, safety, and operational requirements. Customers cannot demand a specific viewing method or location. Such arrangements do not constitute grounds for refunds or compensation when the booked service is provided."],
  },
  {
    heading: "3. Aurora Visibility",
    paragraphs: ["The Northern Lights are a natural phenomenon. Their visibility, intensity, colours, movement, and duration cannot be guaranteed. No refunds or compensation will be provided solely due to weak or absent aurora activity during a completed tour."],
  },
  {
    heading: "4. Tour Arrangements & Weather Conditions",
    paragraphs: ["JiGuang Tour reserves the right to modify, postpone, or cancel tours, activities, schedules, routes, locations, and transportation arrangements due to weather, snow coverage, ice conditions, safety concerns, or operational requirements. Specific attractions, wildlife sightings, fishing results, and outdoor experiences cannot be guaranteed. Where an activity cannot be provided, applicable refund or rescheduling arrangements will be communicated."],
  },
  {
    heading: "5. Cancellation & Refund Policy",
    paragraphs: ["Customer-initiated cancellations are subject to the following conditions, calculated according to the number of days before the scheduled departure date:"],
    bullets: [
      "More than 30 days before departure: Full refund less CAD $100 administration fee per person.",
      "15–30 days before departure: Refund less CAD $250 deposit per person.",
      "Less than 15 days before departure: No refund.",
      "No-show: No refund.",
    ],
    closing: ["All cancellation requests must be submitted in writing. Flight delays, flight cancellations, missed connections, personal illness, visa issues, late arrivals, missed pickups, voluntary withdrawal, and unused services are subject to the above cancellation policy. Reservation changes are subject to availability and approval by JiGuang Tour. Additional charges may apply. All cancellation conditions are subject to applicable law."],
  },
  {
    heading: "6. Flight & Travel Disruptions",
    paragraphs: ["JiGuang Tour is not responsible for flight delays, cancellations, missed connections, hotel cancellations, lost or delayed luggage, visa issues, or other travel disruptions beyond its reasonable control. Additional accommodation, transportation, meals, and other related expenses are the customer's responsibility, except where otherwise required by law."],
  },
  {
    heading: "7. Pickup & Departure",
    paragraphs: ["Customers must provide accurate accommodation and contact information and be ready at the designated pickup location and time. Pickup and departure times may vary due to weather, traffic, road conditions, or operational requirements. Customers who miss their scheduled pickup may be treated as no-shows."],
  },
  {
    heading: "8. Safety & Participant Responsibility",
    paragraphs: ["Customers must follow all safety instructions provided by JiGuang Tour's guides, drivers, and staff. Customers are responsible for ensuring that they are physically capable of participating, wearing appropriate clothing, and complying with all participation requirements. JiGuang Tour reserves the right to refuse or terminate participation when a customer's behaviour or condition creates a safety risk."],
  },
  {
    heading: "9. Assumption of Risk",
    paragraphs: ["Customers acknowledge that outdoor activities involve inherent risks, including extreme cold, frostbite, hypothermia, slippery surfaces, uneven terrain, unsafe ice, wildlife encounters, equipment failure, vehicle accidents, personal injury, disability, or death. Customers voluntarily accept the inherent risks associated with their participation."],
  },
  {
    heading: "10. Photography & Copyright",
    paragraphs: ["Complimentary photography is an additional service and is subject to weather, lighting, equipment conditions, and photographer availability. The quantity, quality, and successful capture of photographs are not guaranteed. JiGuang Tour retains applicable copyright in photographs taken by its photographers. Photographs may be uploaded to shared online galleries for customer access and download. With appropriate consent, identifiable customer photographs may be used on the company's website, social media, advertisements, and promotional materials without monetary compensation. Failure to obtain satisfactory photographs does not constitute grounds for a tour refund."],
  },
  {
    heading: "11. Travel Insurance",
    paragraphs: ["Customers are strongly advised to purchase comprehensive travel insurance, including medical, accident, emergency evacuation, flight cancellation, trip cancellation, trip interruption, and outdoor activity coverage. JiGuang Tour does not provide personal travel or medical insurance. Failure to purchase appropriate insurance is the customer's own decision and responsibility."],
  },
  {
    heading: "12. Personal Belongings & Property Damage",
    paragraphs: ["Customers are responsible for their personal belongings. JiGuang Tour is not responsible for losses or damages beyond its reasonable control. Customers are responsible for applicable repair or replacement costs arising from their negligence, misconduct, or improper use of company vehicles, facilities, or equipment."],
  },
  {
    heading: "13. Force Majeure",
    paragraphs: ["JiGuang Tour reserves the right to modify, postpone, cancel, or terminate services due to circumstances beyond its reasonable control, including severe weather, wildfires, natural disasters, road closures, government restrictions, and transportation disruptions. JiGuang Tour shall not be responsible for additional travel expenses arising from such circumstances, except where required by law."],
  },
  {
    heading: "14. Limitation of Liability",
    paragraphs: ["To the extent permitted by law, JiGuang Tour, its owners, employees, guides, drivers, and representatives shall not be responsible for injuries, accidents, losses, damages, or expenses resulting from customers' own negligence, misconduct, improper use of equipment, failure to follow instructions, or circumstances beyond the company's reasonable control. Nothing in these terms excludes liability or customer rights that cannot legally be waived."],
  },
] as const;

export const CUSTOMER_ACKNOWLEDGEMENT = "CUSTOMER ACKNOWLEDGEMENT & ACCEPTANCE";
export const CUSTOMER_ACCEPTANCE_NOTICE = "By placing or confirming a reservation, paying a deposit or balance, or participating in a tour, each customer confirms that they have received, read, and accepted these Terms & Conditions. No signature is required. The person making the booking is responsible for sharing these terms with all members of their group.";
export const CUSTOMER_ACCEPTANCE_POINTS = [
  "I have read, understood, and accepted these Terms & Conditions, tour descriptions, booking information, and applicable cancellation and refund policies.",
  "I understand that JiGuang Tour determines the aurora viewing method, location, route, and operational arrangements.",
  "I understand that aurora visibility, weather conditions, fishing results, and complimentary photography cannot be guaranteed.",
  "I accept the applicable cancellation fees and non-refundable conditions.",
  "I understand that JiGuang Tour is not responsible for flight cancellations, travel disruptions, or additional expenses beyond its reasonable control.",
  "I understand that purchasing appropriate travel and medical insurance is my responsibility.",
  "I voluntarily accept the inherent risks associated with my selected activities.",
  "I agree to follow all safety instructions and accept responsibility for my own actions, decisions, and personal belongings.",
] as const;

export const CUSTOMER_TERMS_TEXT = [
  "JIGUANG TOUR",
  "4708 NWT Ltd. c/o JiGuang Tour",
  "TERMS & CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT",
  "DIRECTLY OPERATED TOURS & ACTIVITIES",
  ...CUSTOMER_TERMS_SECTIONS.flatMap((section) => [section.heading, ...section.paragraphs, ...(section.bullets || []).map((bullet) => `- ${bullet}`), ...(section.closing || [])]),
  CUSTOMER_ACKNOWLEDGEMENT,
  CUSTOMER_ACCEPTANCE_NOTICE,
  ...CUSTOMER_ACCEPTANCE_POINTS.map((point) => `- ${point}`),
  "JIGUANG TOUR",
  "159 Curry Drive, Yellowknife, NT, Canada X1A 0G4",
  "www.jiguang.ca",
].join("\n\n");
