<template>
    <div
        class="app-surface min-h-screen flex items-center justify-center bg-gray-50 relative overflow-hidden font-sans text-gray-900 dark:bg-[#0a0a0a] dark:text-[#EDEDEC]"
    >
        <div class="absolute inset-0 z-0">
            <div class="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-purple-900/20 rounded-full blur-[120px]" />
            <div class="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-900/20 rounded-full blur-[120px]" />
        </div>

        <Head title="تسجيل الدخول" />

        <div class="relative z-10 w-full max-w-md p-8" dir="rtl">
            <div
                class="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl shadow-2xl p-8 transform transition-all hover:border-white/20"
            >
                <div class="text-center mb-8">
                    <h1
                        class="text-3xl font-bold bg-linear-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent mb-2"
                    >
                        مرحباً بك مجدداً
                    </h1>
                    <p class="text-gray-400 text-sm">أدخل بياناتك للوصول إلى لوحة التحكم</p>
                </div>

                <form class="space-y-6" @submit.prevent="submit">
                    <div class="space-y-2">
                        <label for="email" class="text-sm font-medium text-gray-300 mr-1">البريد الإلكتروني</label>
                        <input
                            id="email"
                            v-model="form.email"
                            type="email"
                            required
                            autofocus
                            autocomplete="username"
                            class="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-transparent transition-all text-right"
                            placeholder="name@example.com"
                        />
                        <div v-if="form.errors.email" class="text-red-400 text-xs mr-1">{{ form.errors.email }}</div>
                    </div>

                    <div class="space-y-2">
                        <label for="password" class="text-sm font-medium text-gray-300 mr-1">كلمة المرور</label>
                        <input
                            id="password"
                            v-model="form.password"
                            type="password"
                            required
                            autocomplete="current-password"
                            class="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-transparent transition-all text-right"
                            placeholder="••••••••"
                        />
                        <div v-if="form.errors.password" class="text-red-400 text-xs mr-1">
                            {{ form.errors.password }}
                        </div>
                    </div>

                    <div class="flex items-center justify-between">
                        <label class="flex items-center space-x-2 space-x-reverse cursor-pointer">
                            <input
                                id="remember"
                                v-model="form.remember"
                                name="remember"
                                type="checkbox"
                                class="w-4 h-4 rounded border-gray-600 bg-black/20 text-purple-600 focus:ring-purple-500/50"
                            />
                            <span class="text-sm text-gray-400">تذكرني</span>
                        </label>
                    </div>

                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="w-full bg-linear-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-medium py-3 rounded-xl shadow-lg hover:shadow-purple-500/25 transform transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                        <span v-if="!form.processing">تسجيل الدخول</span>
                        <span v-else>جاري المعالجة...</span>
                    </button>
                </form>

                <p class="mt-6 text-center text-sm text-gray-400">
                    ليس لديك حساب؟
                    <a href="/register" class="text-purple-400 transition hover:text-purple-300">إنشاء حساب</a>
                </p>
            </div>

            <div class="text-center mt-6 text-sm text-gray-500">
                <p>&copy; {{ year }} EntityRev. جميع الحقوق محفوظة.</p>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Head, useForm } from '@inertiajs/vue3';

const props = defineProps<{
    login_url: string;
    status?: string | null;
}>();

const year = new Date().getFullYear();

const form = useForm({
    email: '',
    password: '',
    remember: false,
});

const submit = () => {
    form.post(props.login_url, {
        onFinish: () => form.reset('password'),
    });
};
</script>
