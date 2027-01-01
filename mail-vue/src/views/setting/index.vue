<template>
  <div class="settings-page">
    <el-scrollbar height="100%">
  <div class="box">
    <div class="container">
      <div class="title">{{$t('profile')}}</div>
      <div class="item setting-row">
        <div>{{$t('emailAccount')}}</div>
        <div>{{ userStore.user?.email }}</div>
      </div>
      <div class="item setting-row">
        <div>{{$t('password')}}</div>
        <div>
          <el-button type="primary" @click="pwdShow = true">{{$t('changePwdBtn')}}</el-button>
        </div>
      </div>
    </div>
    <section v-if="hasPerm('account:query')" class="addresses">
      <div class="title">{{ t('extraAddresses') }}</div>
      <div v-for="row in extras" :key="row.accountId" class="address">
        <span dir="ltr">{{ row.email }}</span>
        <el-button v-if="hasPerm('account:delete')" type="danger" plain size="small"
          :aria-label="t('delete') + ' ' + row.email" :disabled="!!deleting || loading"
          :loading="deleting === row.accountId" @click="removeAddress(row)">{{ t('delete') }}</el-button>
      </div>
      <div v-if="!extras.length && !loading && !more" class="muted">{{ t('noExtraAddresses') }}</div>
      <el-button v-if="more" :loading="loading" :disabled="!!deleting" @click="loadAddresses()">
        {{ t('more') }}
      </el-button>
    </section>
    <div class="language">
      <div class="title">{{$t('language')}}</div>
      <div class="language-row setting-row">
        <div>{{$t('preferredLanguage')}}</div>
        <el-select
            :model-value="langSelect"
            class="language-select"
            placeholder="Select"
            @change="changeLang"
        >
          <el-option label="中文" value="zh" @pointerdown.prevent.stop="changeLang('zh')"/>
          <el-option label="English" value="en" @pointerdown.prevent.stop="changeLang('en')"/>
        </el-select>
      </div>
    </div>
    <div class="preference-item">
      <div class="title" id="theme-label">{{$t('themeStyle')}}</div>
      <ThemeSelector/>
    </div>
    <div class="preference-item">
      <div class="title">{{$t('noticeTitle')}}</div>
      <div class="language-row setting-row">
        <div>{{$t('noticeInfo')}}</div>
        <div>
          <el-button @click="uiStore.showNotice()">{{$t('viewNotice')}}</el-button>
        </div>
      </div>
    </div>
    <div class="del-email" v-perm="'my:delete'">
      <div class="title">{{$t('deleteUser')}}</div>
      <div style="color: var(--regular-text-color);">
        {{$t('delAccountMsg')}}
      </div>
      <div>
        <el-button type="primary" @click="deleteConfirm">{{$t('deleteUserBtn')}}</el-button>
      </div>
    </div>
    <el-dialog v-model="pwdShow" :title="$t('changePassword')" width="340">
      <div class="update-pwd">
        <el-input type="password" :placeholder="$t('newPassword')" v-model="form.password" autocomplete="off" @keyup.enter="submitPwd"/>
        <el-input type="password" :placeholder="$t('confirmPassword')" v-model="form.newPwd" autocomplete="off" @keyup.enter="submitPwd"/>
        <el-button type="primary" :loading="setPwdLoading" @click="submitPwd">{{$t('save')}}</el-button>
      </div>
    </el-dialog>
  </div>
    </el-scrollbar>
  </div>
</template>
<script setup lang="ts">
import {computed, reactive, ref, defineOptions, watch} from 'vue'
import {accountList, accountDelete} from '@/request/account'
import type {Account} from '@entity/account'
import {useAccountStore} from '@/store/account'
import {hasPerm} from '@/perm/perm'
import {resetPassword, userDelete} from "@/request/my";
import {useUserStore} from "@/store/user";
import router from "@/router/index";
import {useI18n} from "vue-i18n";
import {useSettingStore} from "@/store/setting";
import {useUiStore} from "@/store/ui";
import ThemeSelector from "@/components/theme-selector/index.vue";

const { t } = useI18n()
const settingStore = useSettingStore()
const uiStore = useUiStore()
const userStore = useUserStore();
const accountStore = useAccountStore()
const rows = ref<Account[]>([])
const extras = computed(() => rows.value.filter(item => userStore.user &&
  item.accountId !== userStore.user.account.accountId && item.email !== userStore.user.email))
const loading = ref(false)
const more = ref(true)
const deleting = ref(0)
let generation = 0
async function loadAddresses(reset = false) {
  if (!hasPerm('account:query') || (!reset && (loading.value || !more.value))) return
  const request = ++generation
  if (reset) { rows.value = []; more.value = true }
  loading.value = true
  const last = rows.value.at(-1)
  try {
    const page = await accountList(last?.accountId ?? 0, 30, last?.sort)
    if (request !== generation) return
    rows.value.push(...page)
    more.value = page.length === 30
  } catch {
    // The HTTP client displays the error. Keep the cursor available for retry.
  } finally {
    if (request === generation) loading.value = false
  }
}
watch(() => [accountStore.revision, userStore.user?.account.accountId], () => loadAddresses(true), {immediate:true})

async function removeAddress(row: Account) {
  if (deleting.value || !hasPerm('account:delete') || !extras.value.includes(row)) return
  deleting.value = row.accountId
  try {
    await ElMessageBox.confirm(t('deleteAddressWarning', {msg: row.email}), {
      type: 'warning', confirmButtonText: t('delete'), cancelButtonText: t('cancel'),
      confirmButtonClass: 'el-button--danger', closeOnClickModal: false
    })
    if (!extras.value.includes(row) || !userStore.user) return
    await accountDelete(row.accountId)
    if (accountStore.currentAccountId === row.accountId) {
      accountStore.currentAccount = userStore.user.account
      accountStore.currentAccountId = userStore.user.account.accountId
    }
    accountStore.removed(row.accountId)
    ElMessage.success(t('delSuccessMsg'))
  } catch {
    // Cancel leaves the mailbox intact. Request failures are shown by the HTTP client.
  } finally {
    deleting.value = 0
  }
}
const setPwdLoading = ref(false)
const langSelect = ref(settingStore.lang)

defineOptions({
  name: 'setting'
})

function changeLang(lang: "zh" | "en") {
  let setting = {}
  try {
    setting = JSON.parse(localStorage.getItem('setting') || '{}')
  } catch (e) {
    setting = {}
  }
  localStorage.setItem('setting', JSON.stringify({...setting, lang}))
  window.location.reload()
}

const pwdShow = ref(false)
const form = reactive({
  password: '',
  newPwd: '',
})

const deleteConfirm = () => {
  ElMessageBox.confirm(t('delAccountConfirm'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning'
  }).then(() => {
    userDelete().then(() => {
      localStorage.removeItem('token');
      router.replace('/login');
      ElMessage({
        message: t('delSuccessMsg'),
        type: 'success',
        plain: true,
      })
    })
  })
}


function submitPwd() {

  if (setPwdLoading.value) return

  if (!form.password) {
    ElMessage({
      message: t('emptyPwdMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (form.password.length < 6) {
    ElMessage({
      message: t('pwdLengthMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (form.password !== form.newPwd) {
    ElMessage({
      message: t('confirmPwdFailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  setPwdLoading.value = true
  resetPassword(form.password).then(() => {
    ElMessage({
      message: t('saveSuccessMsg'),
      type: 'success',
      plain: true,
    })
    pwdShow.value = false
    setPwdLoading.value = false
    form.password = ''
    form.newPwd = ''
  }).catch(() => {
    setPwdLoading.value = false
  })

}

</script>
<style scoped lang="scss">
.settings-page {
  height: 100%;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.box {
  padding: 40px 40px;

  @media (max-width: 767px) {
    padding: 30px 30px;
  }

  .update-pwd {
    display: flex;
    flex-direction: column;
    gap: 15px;
  }

  .title {
    font-size: 18px;
    font-weight: bold;
  }

  .container {
    font-size: 14px;
    display: grid;
    gap: 20px;
    margin-bottom: 40px;

  }

  .preference-item,
  .language {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-bottom: 40px;
    align-items: flex-start;

  }

  .setting-row {
    width: 100%;
    display: grid;
    grid-template-columns: 120px 220px;
    align-items: center;
    column-gap: 110px;
    font-size: 14px;

    > div:first-child {
      font-weight: bold;
      min-width: 0;
      text-align: left;
    }

    > div:last-child {
      min-width: 0;
      overflow: hidden;
      text-align: left;
    }

    @media (max-width: 767px) {
      grid-template-columns: 120px minmax(0, 1fr);
      column-gap: 24px;
    }
  }

  .addresses {
    max-width: 560px;
    margin-bottom: 40px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    font-size: 14px;
    .muted {color: var(--regular-text-color)}
    .address {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      padding: 10px 0;
      border-bottom: 1px solid var(--el-border-color-lighter);
      span {overflow-wrap: anywhere; min-width: 0}
    }
  }

  .language-select {
    width: 110px;
    max-width: 100%;
  }

  .del-email {
    font-size: 14px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
}
</style>
