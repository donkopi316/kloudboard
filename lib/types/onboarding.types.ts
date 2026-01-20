export type ContentFormat =
  | 'long_video'   
  | 'medium_video'  
  | 'short_video'     
  | 'audio'          
  | 'written'     
  | 'images'       
  | 'animations';   

export type Platform =
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'twitter'
  | 'linkedin'
  | 'snapchat'
  | 'podcast'         
  | 'blog'         
  | 'website'        
  | 'other';

export type UsageType =
  | 'creator'         
  | 'agency';       

export type PaymentMethod =
  | 'manual'         
  | 'automated';      

export type PaymentApp =
  | 'paypal'
  | 'payoneer'
  | 'bank_transfer'
  | 'crypto'
  | 'venmo'
  | 'cashapp'
  | 'zelle'
  | 'revolut';

export type TeamSize =
  | 'solo'
  | 'small'
  | 'medium'
  | 'large';

export interface ContentFormatData {
  id: ContentFormat;
  name: string;
  description: string;
}

export interface PlatformData {
  id: Platform;
  name: string;
}

export interface PaymentAppData {
  id: PaymentApp | string;
  name: string;
}

export interface PaymentMethodData {
  method: PaymentMethod;
  apps: PaymentAppData[];
}

export interface OnboardingAnswers {
  id: string;
  user_id: string;
  project_id: string;
  usage_type?: {
    value: UsageType;
  };
  content_formats: ContentFormatData[];
  platforms: PlatformData[];
  team_size: {
    value: TeamSize;
  };
  tools?: any[];
  payment_methods?: PaymentMethodData;
  created_at: string;
  updated_at: string;
}

export interface PersonalizationProfile {
  primaryFormat: ContentFormat;
  allFormats: ContentFormat[];

  primaryPlatform: Platform;
  allPlatforms: Platform[];
  needsVerticalFormat: boolean;
  needsHorizontalFormat: boolean;
  needsSquareFormat: boolean;

  usageType?: UsageType;
  isCreator: boolean;
  isAgency: boolean;

  paymentMethod?: PaymentMethod;
  paymentApps?: PaymentApp[];
  usesManualPayments: boolean;

  teamSize: TeamSize;
  isSoloCreator: boolean;
  needsCollaborationTools: boolean;

  suggestedTemplates: string[];
  suggestedWorkflow: 'simple' | 'standard' | 'advanced';
  suggestedFeatures: string[];
}

export function generatePersonalizationProfile(
  answers: OnboardingAnswers
): PersonalizationProfile {
  const formats = answers.content_formats.map(f => f.id);
  const platforms = answers.platforms.map(p => p.id);
  const usageType = answers.usage_type?.value;
  const teamSize = answers.team_size.value;
  const paymentMethod = answers.payment_methods?.method;
  const paymentApps = answers.payment_methods?.apps.map(a => a.id as PaymentApp) || [];

  return {
    primaryFormat: formats[0] || 'medium_video',
    allFormats: formats,

    primaryPlatform: platforms[0] || 'youtube',
    allPlatforms: platforms,
    needsVerticalFormat: platforms.some(p => ['tiktok', 'instagram'].includes(p)),
    needsHorizontalFormat: platforms.includes('youtube'),
    needsSquareFormat: platforms.includes('instagram'),

    usageType,
    isCreator: usageType === 'creator',
    isAgency: usageType === 'agency',

    paymentMethod,
    paymentApps,
    usesManualPayments: paymentMethod === 'manual',

    teamSize,
    isSoloCreator: teamSize === 'solo',
    needsCollaborationTools: ['small', 'medium', 'large'].includes(teamSize),

    suggestedTemplates: getSuggestedTemplates(formats),
    suggestedWorkflow: getWorkflowComplexity(teamSize),
    suggestedFeatures: getSuggestedFeatures(platforms, teamSize),
  };
}

function getSuggestedTemplates(
  formats: ContentFormat[]
): string[] {
  const templates: string[] = [];

  if (formats.includes('short_video')) templates.push('short-form-viral');
  if (formats.includes('long_video')) templates.push('long-form-deep-dive');
  if (formats.includes('audio')) templates.push('podcast-template');
  if (formats.includes('written')) templates.push('blog-template');

  return templates;
}

function getWorkflowComplexity(
  teamSize: TeamSize
): 'simple' | 'standard' | 'advanced' {
  if (teamSize === 'solo') {
    return 'simple';
  }
  if (['small', 'medium'].includes(teamSize)) {
    return 'standard';
  }
  return 'advanced';
}

function getSuggestedFeatures(platforms: Platform[], teamSize: TeamSize): string[] {
  const features: string[] = [];

  if (platforms.length > 3) features.push('multi-platform-scheduler');
  if (platforms.includes('youtube')) features.push('youtube-integration');
  if (platforms.includes('tiktok')) features.push('short-form-tools');
  if (['small', 'medium', 'large'].includes(teamSize)) {
    features.push('team-collaboration', 'task-assignments');
  }

  return features;
}
