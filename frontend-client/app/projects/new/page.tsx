"use client";

import { ProjectForm } from "@/components/projects/ProjectForm";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  Sparkles,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

export default function NewProjectPage() {
  const { t, locale } = useI18n();

  const tips = [
    {
      icon: FileText,
      title: locale === 'ar' ? 'حضّر مواصفاتك' : 'Prepare Your Specs',
      description: locale === 'ar' 
        ? 'حدد مواصفات المشروع بدقة للحصول على قائمة مواد دقيقة'
        : 'Define your project specifications accurately for precise BOM generation',
    },
    {
      icon: Sparkles,
      title: locale === 'ar' ? 'توليد تلقائي' : 'Auto Generation',
      description: locale === 'ar'
        ? 'نحن نولد قائمة المواد تلقائياً بناءً على مواصفاتك'
        : 'We automatically generate the Bill of Materials based on your specs',
    },
    {
      icon: CheckCircle2,
      title: locale === 'ar' ? 'كن محدداً' : 'Be Specific',
      description: locale === 'ar'
        ? 'كلما كانت التفاصيل أكثر، كانت العروض أدق'
        : 'The more details you provide, the more accurate quotes you\'ll receive',
    },
  ];

  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-7xl">
        <div className="space-y-8">
          {/* Header */}
          <header className="space-y-4">
            <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 transition-colors">
              <FileText className={`h-3.5 w-3.5 ${locale === 'ar' ? 'ml-1.5' : 'mr-1.5'}`} />
              {t.projects.createNew}
            </Badge>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight">
              {locale === 'ar' ? 'إنشاء مشروع تركيب' : 'Create Installation Project'}
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl leading-relaxed">
              {locale === 'ar'
                ? 'حدد مواصفات المبنى والمصعد. سنقوم بتوليد قائمة المواد تلقائياً وإرسال طلبات عروض أسعار للموردين المعتمدين الذين سيتنافسون على مشروعك.'
                : 'Define your building and elevator specifications. We\'ll generate a bill of materials and automatically send RFQs to verified suppliers who will compete for your business.'}
            </p>
          </header>

          {/* Tips Section */}
          <Card className="bg-gradient-to-br from-blue-50 via-blue-50/80 to-indigo-50/50 dark:from-blue-950/30 dark:via-blue-900/20 dark:to-indigo-900/10 border-blue-200/60 dark:border-blue-800/50 shadow-sm">
            <CardContent className="p-6 sm:p-8">
              <div className="flex items-start gap-3 sm:gap-4 mb-6">
                <div className="rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 p-2.5 shadow-md">
                  <Lightbulb className="h-5 w-5 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-lg text-blue-900 dark:text-blue-100">
                    {locale === 'ar' ? 'نصائح لإنشاء مشروعك' : 'Tips for Creating Your Project'}
                  </h3>
                  <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                    {locale === 'ar'
                      ? 'اتبع هذه الإرشادات للحصول على أفضل العروض من الموردين'
                      : 'Follow these guidelines to get the best quotes from suppliers'}
                  </p>
                </div>
              </div>
              <div className="grid gap-4 sm:gap-5 md:grid-cols-3">
                {tips.map((tip) => {
                  const Icon = tip.icon;
                  return (
                    <div key={tip.title} className="flex items-start gap-3 p-4 rounded-lg bg-white/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-800/30">
                      <div className="rounded-lg bg-blue-500/10 dark:bg-blue-500/20 p-2 flex-shrink-0">
                        <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm text-blue-900 dark:text-blue-100">
                          {tip.title}
                        </p>
                        <p className="text-xs text-blue-700 dark:text-blue-300 mt-1 leading-relaxed">
                          {tip.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Form */}
          <ProjectForm />

          {/* Help Section */}
          <Card className="border-2 border-dashed border-orange-200 dark:border-orange-800/50 bg-orange-50/30 dark:bg-orange-950/10">
            <CardContent className="p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <div className="rounded-lg bg-orange-500/10 dark:bg-orange-500/20 p-2.5 flex-shrink-0">
                  <AlertCircle className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-lg mb-2 text-orange-900 dark:text-orange-100">
                    {locale === 'ar' ? 'تحتاج مساعدة؟' : 'Need Help?'}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {locale === 'ar'
                      ? 'إذا لم تكن متأكداً من كيفية تحديد المواصفات أو تحتاج مساعدة، فريق الدعم لدينا هنا لمساعدتك. تواصل معنا على '
                      : 'If you\'re not sure how to structure your specifications or need assistance, our support team is here to help. Contact us at '}
                    <a href="mailto:support@elevatex.io" className="text-primary hover:underline font-medium">
                      support@elevatex.io
                    </a>
                    {locale === 'ar' ? ' أو اتصل على ' : ' or call '}
                    <a href="tel:+201005551212" className="text-primary hover:underline font-medium" dir="ltr">
                      +20 100 555 1212
                    </a>
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}



