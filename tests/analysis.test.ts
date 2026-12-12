import {describe,expect,it} from "vitest";
import {analyzeRenovations,classifyReview} from "../lib/analysis";
import {sampleProperty,sampleQuotes,sampleReviews} from "../lib/sample";
import type {Quote,Review} from "../lib/types";
const sample=()=>analyzeRenovations({reviews:sampleReviews,quotes:sampleQuotes,roomCount:sampleProperty.roomCount,budget:sampleProperty.budget});
describe("deterministic analysis",()=>{
it("matches the synthetic golden ordering and lanes",()=>{const r=sample();expect(r.reviewCount).toBe(412);expect(r.referenceDate).toBe("2026-11-30");expect(r.issues.map(i=>i.key)).toEqual(["safety:loose-stair-handrail","showers:hot-water","hvac:room-units","wifi:reliability","common-areas:hallway-noise","flooring:lobby-carpet"]);expect(r.issues.map(i=>i.reviewCount)).toEqual([1,38,27,21,15,6]);expect(r.issues.map(i=>i.action)).toEqual(["review-manually","fix-first","fix-first","get-quote","plan-next","can-wait"])});
it("funds only fix-first work",()=>{const r=sample();expect(r.issues.filter(i=>i.funded).map(i=>i.key)).toEqual(["showers:hot-water","hvac:room-units"]);expect(r.plannedSpend).toBe(49000);expect(r.remainingBudget).toBe(11000);expect(r.plannedSpend).toBeLessThanOrEqual(r.budget)});
it("pins a single safety report",()=>{const i=sample().issues[0];expect(i.key).toBe("safety:loose-stair-handrail");expect(i.action).toBe("review-manually");expect(i.funded).toBe(false)});
it("caps uncorroborated non-safety issues at 44",()=>{const reviews:Review[]=[{id:"ONE",date:"2026-11-30",rating:1,text:"There was no hot water.",source:"Google"},...Array.from({length:9},(_,i)=>({id:"OK-"+i,date:"2026-11-29",rating:5,text:"A comfortable stay.",source:"Google"}))];const i=analyzeRenovations({reviews,quotes:[],roomCount:20,budget:10000}).issues[0];expect(i.priorityScore).toBe(44);expect(i.action).toBe("can-wait")});
it("does not classify positive-only text",()=>{expect(classifyReview({id:"P",date:"2026-11-30",rating:5,text:"The WiFi was reliable and the AC worked well.",source:"Google"})).toEqual([])});
it("treats a stale chosen quote as get-quote",()=>{const stale:Quote={id:"STALE",issueKey:"showers:hot-water",projectName:"Old quote",estimatedCost:12000,quotedDate:"2025-01-01"},live:Quote={id:"LIVE",issueKey:"showers:hot-water",projectName:"Current quote",estimatedCost:18000,quotedDate:"2026-10-20"};const i=analyzeRenovations({reviews:sampleReviews,quotes:[stale,live],roomCount:84,budget:60000,selectedQuoteIds:{"showers:hot-water":"STALE"}}).issues.find(x=>x.key==="showers:hot-water");expect(i?.selectedQuote?.id).toBe("STALE");expect(i?.quoteIsCurrent).toBe(false);expect(i?.action).toBe("get-quote");expect(i?.funded).toBe(false)});
it("rejects operational quotes",()=>expect(sample().rejectedQuoteIds).toEqual(["Q-OPS-REJECT"]));
it("is byte-for-byte deterministic",()=>expect(JSON.stringify(sample())).toBe(JSON.stringify(sample())));
});
