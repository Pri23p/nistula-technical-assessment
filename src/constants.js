export const SUPPORTED_SOURCES = [
  "whatsapp",
  "booking_com",
  "airbnb",
  "instagram",
  "direct"
];

export const QUERY_TYPES = [
  "pre_sales_availability",
  "pre_sales_pricing",
  "post_sales_checkin",
  "special_request",
  "complaint",
  "general_enquiry"
];

export const PROPERTY_CONTEXT = {
  "villa-b1": {
    propertyName: "Villa B1, Assagao, North Goa",
    bedrooms: 3,
    maxGuests: 6,
    privatePool: true,
    checkIn: "2pm",
    checkOut: "11am",
    baseRate: 18000,
    baseOccupancy: 4,
    extraGuestPerNight: 2000,
    wifiPassword: "Nistula@2024",
    caretakerAvailability: "8am to 10pm",
    chefOnCall: "Yes, pre-booking required",
    april20To24Availability: "Available",
    cancellation: "Free up to 7 days before check-in"
  },
  "sunset-villa-s2": {
    propertyName: "Sunset Villa S2, Candolim, Goa",
    bedrooms: 4,
    maxGuests: 8,
    beachAccess: true,
    checkIn: "3pm",
    checkOut: "11am",
    baseRate: 25000,
    baseOccupancy: 6,
    extraGuestPerNight: 2500,
    wifiPassword: "Sunset@2025",
    privateChef: "Available on request",
    poolHeating: "Available at extra charge",
    caretakerAvailability: "24/7",
    june5To10Availability: "Available",
    cancellation: "Free cancellation up to 10 days before check-in",
    parking: "Available for 2 cars"
  },
  "ocean-c3": {
    propertyName: "Oceanview Cottage C3, Anjuna, Goa",
    bedrooms: 2,
    maxGuests: 4,
    seaView: true,
    checkIn: "1pm",
    checkOut: "10am",
    baseRate: 12500,
    baseOccupancy: 2,
    extraGuestPerNight: 1500,
    wifiPassword: "OceanStay@2025",
    caretakerAvailability: "24/7",
    breakfastIncluded: "Yes",
    airportTransfer: "Available on request (chargeable)",
    petPolicy: "Small pets allowed",
    may10To15Availability: "Not Available",
    cancellation: "50% refund up to 5 days before check-in",
    parking: "Free private parking available"
  }
};

export const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
