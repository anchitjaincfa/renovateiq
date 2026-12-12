export type Lane="capex"|"safety"|"operational";
export type RecommendationAction="review-manually"|"operational-follow-up"|"fix-first"|"get-quote"|"plan-next"|"can-wait";
export type ConfidenceBand="High"|"Medium"|"Low";
export interface Review{id:string;date:string;rating:number;ratingScale?:5|10;text:string;source?:string;roomType?:string;stayType?:string}
export interface Quote{id:string;issueKey:string;projectName:string;estimatedCost:number;quotedDate?:string;vendor?:string;lowEstimate?:number;highEstimate?:number;notes?:string}
export interface TaxonomyRule{key:string;category:string;topic:string;label:string;lane:Lane;phrases:readonly {text:string;severity:40|70|90|100}[]}
export interface ReviewMatch{reviewId:string;issueKey:string;severity:number}
export interface ScoreComponents{frequency:number;severity:number;ratingDrag:number;recency:number;confidence:number;guestImpact:number;costEfficiency:number|null}
export interface IssueResult{key:string;category:string;topic:string;label:string;lane:Lane;action:RecommendationAction;confidenceBand:ConfidenceBand;reviewIds:string[];reviewCount:number;weightedReviewShare:number;distinctMonths:number;distinctSources:number;components:ScoreComponents;priorityScore:number;selectedQuote:Quote|null;quoteIsCurrent:boolean;funded:boolean;rationale:string[]}
export interface AnalysisInput{reviews:Review[];quotes:Quote[];roomCount:number;budget:number;selectedQuoteIds?:Record<string,string>}
export interface AnalysisResult{referenceDate:string;reviewCount:number;averageRating:number;budget:number;plannedSpend:number;remainingBudget:number;issues:IssueResult[];rejectedQuoteIds:string[]}
