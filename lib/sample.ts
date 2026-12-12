import type {Quote,Review} from "./types";
const SOURCES=["Google","TripAdvisor","Booking.com"] as const, REF=Date.parse("2026-11-30T00:00:00.000Z"), DAY=86400000;
const dateFor=(i:number,span:number)=>new Date(REF-(i%span)*DAY).toISOString().slice(0,10);
function make(prefix:string,count:number,text:string,rating:number,start:number):Review[]{return Array.from({length:count},(_,i)=>({id:`${prefix}-${String(i+1).padStart(3,"0")}`,date:dateFor(start+i,150),rating,ratingScale:5,text,source:SOURCES[i%3]}))}
const neutral:Review[]=Array.from({length:304},(_,i)=>({id:`N-${String(i+1).padStart(3,"0")}`,date:dateFor(i,420),rating:4.4,ratingScale:5,text:"A comfortable stay with a clean room and friendly welcome.",source:SOURCES[i%3]}));
export const sampleReviews:Review[]=[
...make("SH",38,"The room was clean, but the shower went cold every morning.",2.1,2),
...make("HV",27,"The AC rattled all night and the room would not cool.",2.2,7),
...make("WF",21,"The WiFi kept dropping whenever I tried to work.",2.8,12),
...make("HN",15,"Hallway noise kept me awake even though the staff were kind.",3,17),
...make("LC",6,"The lobby carpet looked tired, but the guest room was spotless.",3.7,22),
{id:"SAFE-001",date:"2026-11-28",rating:2,ratingScale:5,text:"The stair handrail was loose near the second-floor landing.",source:"Google"},...neutral];
export const sampleQuotes:Quote[]=[
{id:"Q-SH-1",issueKey:"showers:hot-water",projectName:"Replace mixing valves",vendor:"Apex Plumbing",estimatedCost:18000,quotedDate:"2026-10-20"},
{id:"Q-SH-2",issueKey:"showers:hot-water",projectName:"Replace valves and shower heads",vendor:"Coastal Mechanical",estimatedCost:19500,quotedDate:"2026-10-28"},
{id:"Q-HVAC-1",issueKey:"hvac:room-units",projectName:"Replace 14 room AC units",vendor:"Peninsula Climate",estimatedCost:31000,quotedDate:"2026-10-14"},
{id:"Q-NOISE-1",issueKey:"common-areas:hallway-noise",projectName:"Hallway acoustic treatment",vendor:"QuietStay Interiors",estimatedCost:42000,quotedDate:"2026-09-30"},
{id:"Q-CARPET-1",issueKey:"flooring:lobby-carpet",projectName:"Replace lobby carpet",vendor:"Monterey Flooring",estimatedCost:9000,quotedDate:"2026-10-05"},
{id:"Q-OPS-REJECT",issueKey:"staff-service:front-desk",projectName:"Front-desk training",estimatedCost:4000,quotedDate:"2026-10-01"}];
export const sampleProperty={name:"Harborlight Hotel",location:"Monterey, California",synthetic:true,roomCount:84,budget:60000} as const;
